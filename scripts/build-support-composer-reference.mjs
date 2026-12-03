// Optional local reference builder. Imports actual support-app CSS; never copies its assets into Supervisor.
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readdir, writeFile } from 'node:fs/promises';
const [supportRoot, output] = process.argv.slice(2);
if (!supportRoot || !output) throw Error('Usage: node scripts/build-support-composer-reference.mjs /absolute/support-app /absolute/temporary-output');
const requireSupport = createRequire(resolve(supportRoot, 'package.json'));
const { build } = await import(pathToFileURL(requireSupport.resolve('vite')).href);
const { vanillaExtractPlugin } = await import(pathToFileURL(requireSupport.resolve('@vanilla-extract/vite-plugin')).href);
await build({ configFile: false, root: supportRoot, base: './', plugins: [vanillaExtractPlugin()], resolve: { alias: { support: supportRoot, ui: resolve(supportRoot, 'ui') } }, build: { rollupOptions: { input: resolve('scripts/fixtures/support-composer/main.ts') }, outDir: output, emptyOutDir: true } });
const assets = await readdir(resolve(output, 'assets'));
const css = assets.find(name => name.endsWith('.css'));
const js = assets.find(name => name.endsWith('.js'));
await writeFile(resolve(output, 'index.html'), `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>@font-face { font-family: Inter; src: url('/fonts/inter-variable.woff2') format('woff2'); font-weight: 100 900; }</style><link rel="stylesheet" href="assets/${css}"><main></main><script type="module" src="assets/${js}"></script>`);
