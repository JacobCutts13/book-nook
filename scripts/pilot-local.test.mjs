import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { build } from "esbuild";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

async function learner(t, access) {
  const dir = await mkdtemp(join(process.cwd(), ".pilot-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await build({
    entryPoints: ["pilot/server.ts", "pilot/state.ts"],
    bundle: true,
    packages: "external",
    platform: "node",
    format: "esm",
    outdir: dir,
  });
  const { createServer } = await import(pathToFileURL(join(dir, "server.js")));
  const { initial } = await import(pathToFileURL(join(dir, "state.js")));
  let session = initial();
  let revision = 0;
  const store = {
    load: async () => ({ session, etag: revision ? String(revision) : undefined }),
    save: async (next, etag) => {
      assert.equal(etag, revision ? String(revision) : undefined);
      session = structuredClone(next);
      revision++;
    },
  };
  async function connect() {
    const server = createServer(store, "", access);
    const client = new Client({ name: "pilot-test", version: "1" });
    const [local, remote] = InMemoryTransport.createLinkedPair();
    await server.connect(remote);
    await client.connect(local);
    t.after(() => client.close());
    return async (name, args = {}) => {
      const result = await client.callTool({ name, arguments: args });
      assert.ok(!result.isError, JSON.stringify(result.content));
      return result.structuredContent;
    };
  }

  return { connect, saved: () => session };
}

test("a learner can retry a missed question and resume from a new client", async (t) => {
  const { connect, saved } = await learner(t);
  const call = await connect();
  const pair = saved().deck[0];
  const source = [pair.first.quote, pair.retry.quote].join("\n");
  const chapter = await call("save_chapter", { title: "Pilot", source, pairs: [pair] });
  const secondTab = await connect();
  const displayed = await secondTab("resume_study");
  assert.deepEqual(displayed, chapter);
  const wrong = {
    sessionId: chapter.sessionId,
    step: 0,
    choice: (pair.first.correct + 1) % pair.first.options.length,
  };
  const retry = await call("answer_question", wrong);
  assert.equal(retry.stem, pair.retry.stem, "a miss should open the follow-up question");
  assert.deepEqual(await call("answer_question", wrong), retry);
  assert.deepEqual(saved().answers, [wrong.choice], "a replay should persist one answer");
  await assert.rejects(
    secondTab("answer_question", {
      sessionId: displayed.sessionId,
      step: displayed.step,
      choice: pair.first.correct,
    }),
    /Answer no longer applies/,
    "a stale tab must reject a different answer for the same step",
  );
  assert.deepEqual(await secondTab("resume_study"), retry);
  assert.deepEqual(await call("resume_study"), retry);
  assert.deepEqual(saved().answers, [wrong.choice]);
  const resume = await connect();
  assert.deepEqual(await resume("resume_study"), retry);
  const done = await resume("answer_question", { ...wrong, step: 1, choice: pair.retry.correct });
  assert.equal(done.complete, true);
});

test("a learner can resume a follow-up and their agent can discover the previous mistake", async t => {
  const sourceId = randomUUID();
  const quote = "A leap year has 366 days.";
  const refs = [{ knowledgeSourceId: sourceId, anchor: { type: "pdf", page: 3 }, snippet: quote }];
  const { connect } = await learner(t, {
    validateRefs: async references => {
      for (const ref of references) {
        if (ref.knowledgeSourceId !== sourceId || ref.anchor.page !== 3 || ref.snippet !== quote) {
          throw Error("Source reference unavailable.");
        }
      }
    },
    evidenceUrl: () => "https://example.test/calendar#page=3",
  });
  const call = await connect();
  const summary = { type: "summary", content: { text: quote }, knowledgeSourceRefs: refs };
  const question = { type: "multipleChoice", knowledgeSourceRefs: refs,
    content: { prompt: "How long is a leap year?", choices: ["365 days", "366 days"], correctIndex: 1, rationale: quote } };
  await assert.rejects(call("create_modules", { modules: [summary, {
    ...question, knowledgeSourceRefs: [{ ...refs[0], snippet: "An unsupported claim" }],
  }] }));
  assert.deepEqual((await call("show_module")).modules, [], "an invalid batch must not publish its summary");

  const args = { modules: [summary, question] };
  const { modules } = await call("create_modules", args);
  assert.deepEqual(modules.map(m => m.type), ["summary", "multipleChoice"]);
  const questionId = modules[1].id;
  assert.deepEqual((await call("create_modules", args)).modules.map(m => m.id), modules.map(m => m.id));
  assert.ok(!("correctIndex" in modules[1].content));
  const wrong = { moduleId: questionId, choiceIndex: 0, attemptId: randomUUID() };
  await assert.rejects(call("answer_question", { ...wrong, moduleId: modules[0].id }));
  await call("answer_question", wrong);
  const replay = await call("answer_question", wrong);
  assert.equal(replay.modules[0].attempts.length, 1);
  await assert.rejects(call("answer_question", { ...wrong, choiceIndex: 1 }));
  await assert.rejects(call("answer_question", { ...wrong, attemptId: randomUUID() }));

  const followup = { ...question, content: { ...question.content, prompt: "Which year includes one extra day?" } };
  const next = await call("create_modules", { modules: [followup] });
  const fresh = await connect();
  const resume = await fresh("show_module");
  assert.equal(resume.modules[0].id, next.modules[0].id);
  assert.equal(resume.modules[0].attempts.length, 0);
  assert.equal(resume.recentAttempts.length, 1);
  const previous = resume.recentAttempts[0];
  assert.equal(previous.moduleId, questionId);
  assert.equal(previous.prompt, question.content.prompt);
  assert.equal(previous.choices[previous.choiceIndex], "365 days");
  assert.equal(previous.correct, false);
  assert.equal(previous.knowledgeSourceRefs[0].knowledgeSourceId, sourceId);
  const retry = await fresh("answer_question", { moduleId: questionId, choiceIndex: 1,
    attemptId: randomUUID(), previousAttemptId: wrong.attemptId });
  assert.deepEqual(retry.modules[0].attempts.map(attempt => attempt.correct), [false, true]);
});
