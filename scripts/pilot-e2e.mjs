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
  for (const name of ["resume_study", "show_module", "answer_question"]) {
    assert.ok(discovery.tools.some(tool => tool.name === name), name);
  }
  assert.ok(!discovery.tools.some(tool => tool.name === "save_chapter"));
  const resource = await a.readResource({ uri: discovery.tools.find(t => t.name === "resume_study")._meta.ui.resourceUri });
  assert.match(resource.contents[0].mimeType, /mcp-app/);
  assert.deepEqual((await value(a, "resume_study")).modules, []);
  const desktop = await connect(primary, true);
  assert.deepEqual(await value(desktop, "resume_study"), await value(a, "show_module"));
  await desktop.close();
  const fresh = await connect(primary, true);
  assert.deepEqual((await value(fresh, "resume_study")).modules, []);
  assert.deepEqual((await value(other, "resume_study")).modules, []);
  console.log("PASS auth, discovery, module resource, empty resume, desktop restart and isolation; module persistence exercised by test:mvp");

} finally {
  await Promise.allSettled(clients.map((c) => c.close()));
}
