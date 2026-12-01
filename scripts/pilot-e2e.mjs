import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const url = new URL("https://supervisor-jacobcutts.vercel.app/api/mcp");
const key = readFileSync(".invite-signing-key");
function token() {
  const id = randomBytes(16).toString("hex");
  return id + "." + createHmac("sha256", key).update(id).digest("hex");
}
const clients = [];
async function connect(token, desktop = false) {
  const client = new Client({ name: "pilot-test", version: "1" });
  await client.connect(
    desktop
      ? new StdioClientTransport({
          command: process.execPath,
          args: [".desktop-build/relay.cjs"],
          env: { SUPERVISOR_TOKEN: token },
        })
      : new StreamableHTTPClientTransport(url, {
          requestInit: { headers: { Authorization: "Bearer " + token } },
        }),
  );
  clients.push(client);
  return client;
}
const call = (c, name, args = {}) => c.callTool({ name, arguments: args });
async function value(c, name, args) {
  const r = await call(c, name, args);
  assert.ok(!r.isError, JSON.stringify(r.content));
  return r.structuredContent;
}
try {
  const bundle = await fetch(new URL("/supervisor.mcpb", url));
  assert.equal(bundle.status, 200);
  // ZIP timestamps may differ between builds. Verify the executable itself.
  const temp = mkdtempSync(join(tmpdir(), "supervisor-bundle-"));
  try {
    const file = join(temp, "supervisor.mcpb");
    writeFileSync(file, Buffer.from(await bundle.arrayBuffer()));
    assert.deepEqual(
      execFileSync("unzip", ["-p", file, "relay.cjs"]),
      readFileSync(".desktop-build/relay.cjs"),
    );
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  assert.equal((await fetch(url, { method: "POST" })).status, 401);
  const primary = token(),
    a = await connect(primary),
    b = await connect(primary),
    other = await connect(token());
  const discovery = await a.listTools();
  for (const name of ["resume_study", "save_chapter", "answer_question"]) {
    assert.ok(discovery.tools.some((tool) => tool.name === name), name);
  }
  const resource = await a.readResource({
    uri: discovery.tools.find((t) => t.name === "resume_study")._meta.ui
      .resourceUri,
  });
  assert.match(resource.contents[0].mimeType, /mcp-app/);
  const sample = await value(a, "resume_study");
  assert.equal(sample.step, 0);
  const q = {
    skill: "Loans",
    stem: "Which book can leave?",
    options: ["Reference", "Loan"],
    correct: 1,
    why: "Loan books circulate.",
    quote: "Loan books circulate.",
  };
  const chapter = {
    title: "Library",
    source: q.quote,
    pairs: [{ first: q, retry: { ...q, stem: "Which book can go home?" } }],
  };
  assert.ok(
    (await call(a, "save_chapter", { ...chapter, source: "Different passage" }))
      .isError,
  );
  const { sessionId } = await value(a, "save_chapter", chapter);
  assert.ok(
    (
      await call(a, "answer_question", {
        sessionId: sample.sessionId,
        step: 0,
        choice: 0,
      })
    ).isError,
  );
  assert.ok(
    (await call(a, "answer_question", { sessionId, step: 0, choice: 5 }))
      .isError,
  );
  const race = await Promise.all(
    [a, b].map((c) =>
      call(c, "answer_question", { sessionId, step: 0, choice: 0 }),
    ),
  );
  assert.ok(race.some((r) => !r.isError));
  assert.equal(
    (await value(b, "answer_question", { sessionId, step: 0, choice: 0 })).step,
    1,
  );
  assert.ok(
    (await call(b, "answer_question", { sessionId, step: 0, choice: 1 }))
      .isError,
  );
  await a.close();
  await b.close();
  const desktop = await connect(primary, true);
  const resumed = await value(desktop, "resume_study");
  assert.equal(resumed.retry, true);
  assert.equal(resumed.title, "Library");
  assert.equal(resumed.step, 1);
  assert.equal(
    (await value(desktop, "answer_question", { sessionId, step: 1, choice: 1 }))
      .complete,
    true,
  );
  await desktop.close();
  const fresh = await connect(primary, true);
  assert.equal((await value(fresh, "resume_study")).complete, true);
  assert.ok(
    (await call(fresh, "answer_question", { sessionId, step: 2, choice: 0 }))
      .isError,
  );
  assert.equal(
    (await value(other, "resume_study")).title,
    "A clear nursing handoff",
  );
  console.log(
    "PASS auth, discovery/UI resource, grounded import, invalid choices, concurrency, replay, stale answer, remote → desktop resume, desktop restart, completion, isolation",
  );
} finally {
  await Promise.allSettled(clients.map((c) => c.close()));
}
