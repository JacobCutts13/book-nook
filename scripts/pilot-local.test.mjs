import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { build } from "esbuild";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

test("a learner can retry a missed question and resume from a new client", async (t) => {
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
    const server = createServer(store, "");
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

  const call = await connect();
  const pair = session.deck[0];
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
  assert.deepEqual(session.answers, [wrong.choice], "a replay should persist one answer");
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
  assert.deepEqual(session.answers, [wrong.choice]);
  const resume = await connect();
  assert.deepEqual(await resume("resume_study"), retry);
  const done = await resume("answer_question", { ...wrong, step: 1, choice: pair.retry.correct });
  assert.equal(done.complete, true);
});
