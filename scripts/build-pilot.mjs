import { build } from "esbuild";
import { writeFileSync } from "node:fs";
const widget = await build({
  entryPoints: ["pilot/widget.ts"],
  bundle: true,
  write: false,
  minify: true,
});
writeFileSync(
  "study-widget.html",
  '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px Georgia;color:#20392e;background:#fffcf3}main{max-width:40em;margin:auto;padding:12px}button{display:block;padding:12px;margin:6px 0;width:100%;text-align:left;color:inherit;background:transparent;border:1px solid}</style><main aria-live="polite">Opening Supervisor…</main><script>' +
    widget.outputFiles[0].text.replaceAll("</script", "<\\/script") +
    "</script>",
);
import { mkdirSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
mkdirSync(".desktop-build", { recursive: true });
await build({
  entryPoints: ["desktop/relay.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  outfile: ".desktop-build/relay.cjs",
  minify: true,
});
copyFileSync("desktop/manifest.json", ".desktop-build/manifest.json");
mkdirSync("public", { recursive: true });
execFileSync(
  "zip",
  ["-q", "-X", "../public/supervisor.mcpb", "manifest.json", "relay.cjs"],
  { cwd: ".desktop-build" },
);
