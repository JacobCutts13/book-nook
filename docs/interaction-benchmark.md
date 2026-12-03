# Interaction benchmark

Run `node scripts/benchmark-interactions.mjs` after `npm ci`. Output defaults to `/tmp/supervisor-interactions.json`; set `BENCH_OUTPUT` to retain it elsewhere. `BENCH_SAMPLES` defaults to 30 per latency condition.

The harness bundles the widget with production minification and mounts it through AppBridge using synthetic questions. It records click activation and DOM visibility followed by a rendering opportunity, plus host request start/end. Each condition includes a separate first-page sample and 30 warm-browser samples, each in a new page. This is not a cold-process benchmark. Synthetic delay is applied once per tool round trip.

Pending, grade and next-card distributions include observed count, p50, p95 and max. Missing pending frames remain missing rather than being reported as zero. The next-card time includes the existing 650ms feedback dwell. Request timestamps use the Node clock; frame timestamps use the iframe clock and must not be subtracted from one another.

Limitations: no compositor presentation timestamps, scroll settlement, server load/save/notes/citation spans, persistence acknowledgement, response fault scenarios, or actual Claude-host measurements yet. No performance budget assertions or optimization claims are justified by this initial harness. Run without concurrent tests/builds for comparisons. Record repository dirty state alongside the reported HEAD when collecting evidence from uncommitted edits.
