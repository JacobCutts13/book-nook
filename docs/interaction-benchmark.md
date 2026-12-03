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
