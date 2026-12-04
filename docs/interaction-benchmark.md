> Historical benchmark: the current widget initializes from the create_modules result with zero initialization reads. The browsing tools measured below have been removed.

# Interaction benchmark

Run `node scripts/benchmark-interactions.mjs` after `npm ci`. Output defaults to `/tmp/supervisor-interactions.json`; set `BENCH_OUTPUT` to retain it elsewhere. `BENCH_SAMPLES` defaults to 30 per latency condition.

The harness bundles the widget with production minification and mounts it through AppBridge using synthetic questions. It records click activation and DOM visibility followed by a rendering opportunity, plus host request start/end. Each condition includes a separate first-page sample and 30 warm-browser samples, each in a new page. This is not a cold-process benchmark. Synthetic delay is applied once per tool round trip.

Pending, grade and next-card distributions include observed count, p50, p95 and max. Missing pending frames remain missing rather than being reported as zero. The next-card time includes the existing 650ms feedback dwell. Request timestamps use the Node clock; frame timestamps use the iframe clock and must not be subtracted from one another.

Limitations: no compositor presentation timestamps, scroll settlement, server load/save/notes/citation spans, persistence acknowledgement, response fault scenarios, or actual Claude-host measurements yet. No performance budget assertions or optimization claims are justified by this initial harness. Run without concurrent tests/builds for comparisons. Record repository dirty state alongside the reported HEAD when collecting evidence from uncommitted edits.

The optimized widget receives answer keys only in `_meta.grading`, outside model-visible structured content. `answer_question` reuses `continue` and `widgetKey` to atomically save the attempt and progression. This mode returns only the authoritative answered module, without loading notes or citation previews. `_meta.timings` reports accumulated store load/save milliseconds, notes and citation reconstruction timings and the attempt ID as correlation ID; no source text, credentials or notes are included. Duplicate IDs with different answers and stale previous attempts retain server rejection.

Use `BENCH_WIDGET_ENTRY=/absolute/path/to/baseline/pilot/widget.ts` to bundle an older source snapshot with its own module CSS using the same harness. Baseline source for the comparison is commit `b286da2` (widget unchanged from main `bae34ca`). The report's HEAD describes the harness checkout; `widgetEntry` identifies the separately bundled baseline. Request delay is simulated once per round trip, not measured network RTT. `afterDwell` is next-frame minus grade-frame minus 650ms; small negative values can occur because frame observation quantizes both milestones. Request counts measure calls initiated through the bridge.

## Clean comparison

Baseline widget: `b286da2` (same widget as main `bae34ca`). Optimized widget: `4be8148`. Both use the same harness, synthetic two-module fixture, browser version and 640×800 viewport. Runs were sequential, without concurrent tests/builds. Each version has 30 warm-browser samples per simulated round-trip delay, plus one separately labeled first-page sample per condition. There were zero failures in either version. Raw records are in `interaction-benchmark-baseline.json` and `interaction-benchmark-optimized.json`.

| Simulated delay | Grade p95 baseline → optimized | Next card p95 baseline → optimized | Beyond dwell p95 baseline → optimized |
| --- | --- | --- | --- |
| 0 ms | 69 → 27 ms | 725 → 676 ms | 8 → 1 ms |
| 100 ms | 160 → 27 ms | 927 → 675 ms | 118 → 1 ms |
| 500 ms | 559 → 27 ms | 1,726 → 676 ms | 518 → 1 ms |

Optimized pending feedback p95 was 27 ms or less. The next-card measurements include the explicit 650ms dwell; beyond-dwell values are calculated per interaction before taking percentiles. Total bridge calls fell from three to two, including one initialization `show_module` call in both versions: the answer interaction itself fell from two calls to one. Raw request spans use the host clock and frame observations use the browser clock; they are not cross-subtracted.

The regression tests enforce causal budgets rather than noisy workstation cutoffs: local grade and next-card visibility must occur while persistence is deliberately unresolved, and rapid answers must remain independent. Failed writes, lost acknowledgements and same-ID retries are tested separately. The numerical budgets remain observational, not CI timing assertions. No claims are made for cold-process performance, actual network/storage latency, native Claude host overhead, compositor presentation times or scroll settlement. Authenticated deployed synthetic tests and the five deployment-dependent tests were not run.

## Summary Continue and 150 ms dwell

Comparison collected sequentially without concurrent tests/builds on 2026-12-04. Baseline widget source is `3bdf1decca104f4aba6129734e820cb0ff5ebd79` (origin/main after PR36); current widget and harness are `0cdb595107754ed71684dd05d1b32eb9f37fef5c`. The baseline was bundled from a git archive with the same installed dependencies. Each of the four runs has 30 warm-browser samples per delay plus a separately labeled first-page sample. All 372 samples passed. Raw samples, request timestamps, browser/environment details, and p50/p95/max are in `progress-benchmark-{baseline,current}-{question,summary}.json`.

| Synthetic round-trip delay | Summary next-card p95 baseline → current | Question next-card p95 baseline → current |
| --- | --- | --- |
| 0 ms | 69.7 → 29.3 ms | 676.3 → 196.9 ms |
| 100 ms | 158.6 → 27.8 ms | 675.3 → 189.3 ms |
| 500 ms | 559.3 → 26.4 ms | 675.1 → 189.3 ms |

These are synthetic AppBridge activation-to-rendering-opportunity measurements, not real Claude-host latency or compositor/scroll-settlement measurements. Current questions include 150 ms intentional dwell; baseline questions include 650 ms. Summary runs have no feedback dwell. Missing summary grade/pending metrics are intentionally absent. Outstanding requests can end after the observed reveal; pages close after measurement, so request traces are not durability evidence. Behavioral tests separately gate persistence and exercise failed/lost acknowledgements.

Reproduce with `BENCH_OUTPUT=<file> node scripts/benchmark-interactions.mjs`; add `BENCH_MODE=summary` for summaries. Baseline runs additionally use `BENCH_WIDGET_ENTRY=<archive>/pilot/widget.ts BENCH_DWELL=650`. Current dwell defaults to 150. Run each command sequentially without concurrent tests/builds.

Validation: `SUPERVISOR_SEARCH_TEST_URL=postgresql://postgres:supervisor@localhost:55439/postgres npm test` passed 59/59 with zero skips against disposable PostgreSQL 17; `npm run build` passed. The suite includes real in-memory MCP persistence/idempotency/fresh-resume tests, AppBridge delayed/lost/failed summary and answer responses, rapid summary/question/summary sequences, note drafts and Undo, and controlled browser-clock assertions for 150 ms/zero reduced-motion dwell. No personal data or settings were changed. Deployed `npm run test:mvp` and `npm run test:pilot` were attempted but could not start because `.invite-signing-key` is absent; native Claude verification was not performed. Independent review is required before merge.
