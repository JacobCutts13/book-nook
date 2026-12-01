import { chromium } from "playwright-core";
import { build } from "esbuild";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { readFileSync } from "node:fs";
import { createHmac, randomBytes } from "node:crypto";
import assert from "node:assert/strict";
const id = randomBytes(16).toString("hex");
const secret = createHmac("sha256", readFileSync(".invite-signing-key"))
  .update(id)
  .digest("hex");
const client = new Client({ name: "browser-test", version: "1" });
await client.connect(
  new StreamableHTTPClientTransport(
    new URL("https://supervisor-jacobcutts.vercel.app/api/mcp"),
    {
      requestInit: {
        headers: { Authorization: "Bearer " + id + "." + secret },
      },
    },
  ),
);
const resource = await client.readResource({
  uri: "ui://supervisor/study.html",
});
const host = await build({
  stdin: {
    contents: `import {AppBridge,PostMessageTransport} from '@modelcontextprotocol/ext-apps/app-bridge';const bridge=new AppBridge(null,{name:'Test host',version:'1'},{serverTools:{}});bridge.oncalltool=p=>window.forward(p);window.mount=async html=>{const frame=document.querySelector('iframe');await bridge.connect(new PostMessageTransport(frame.contentWindow,frame.contentWindow));frame.srcdoc=html}`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.route("https://pilot.test/", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<iframe sandbox="allow-scripts" style="width:100%;height:760px;border:0"></iframe>',
    }),
  );
  let loseResponse = true;
  await page.exposeFunction("forward", async (p) => {
    const result = await client.callTool(p);
    if (p.name === "answer_question" && loseResponse) {
      loseResponse = false;
      throw Error("Simulated response loss");
    }
    return result;
  });
  for (let visit = 0; visit < 2; visit++) {
    await page.goto("https://pilot.test/");
    await page.addScriptTag({ content: host.outputFiles[0].text });
    await page.evaluate(
      (html) => window.mount(html),
      resource.contents[0].text,
    );
    const frame = page.frameLocator("iframe");
    if (!visit) {
      await frame.getByRole("button").nth(2).click();
      await frame
        .getByRole("button", { name: "Reload saved progress" })
        .click();
    }
    await frame
      .getByRole("heading", {
        name: "Which line belongs first when calling about a change?",
      })
      .waitFor();
  }
  const state = await client.callTool({ name: "resume_study", arguments: {} });
  assert.equal(state.structuredContent.step, 1);
  console.log(
    "PASS SDK host renders mobile-width sandbox, lost answer response recovers, fresh iframe resumes same retry",
  );
} finally {
  await browser.close();
  await client.close();
}
