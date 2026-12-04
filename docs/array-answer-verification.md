# Array answer verification

Base: `b162a4c` (PR #38). Local macOS arm64, Node 22.22.2, Playwright Chromium, disposable PostgreSQL 15 on loopback port 18779. Applied all three SQL schema files. No production writes or deployment.

Commands:

- `npm ci`: passed, zero audit vulnerabilities.
- `SUPERVISOR_SEARCH_TEST_URL=postgresql://127.0.0.1:18779/postgres SUPERVISOR_FEEDBACK_TEST_URL=postgresql://127.0.0.1:18779/postgres npm test`: 68 passed, zero failures/skips; full database-backed behavioral suite, including notes/citations, saved grades, isolation, queued writes, lost acknowledgements, fresh resume, canonical selection replay and invalid arrays.
- `npm run build`: passed.
- `git diff --check`: passed. Tracked-source scan for the retired singular answer-property spellings: zero matches.
- `BENCH_SAMPLES=5 BENCH_OUTPUT=/tmp/supervisor-array-benchmark.json node scripts/benchmark-interactions.mjs`: zero failed samples. At 0/100/500ms simulated persistence latency, grade medians 24.9/25.4/25.0ms and next-module medians 183.8/186.9/183.3ms. Existing 30-sample baseline medians are 25.4/25.1/25.3ms and 184.4/184.0/186.5ms respectively. This small synthetic run shows no material median regression and retains latency independence; it does not establish production tail-latency parity.

The loading matrix covers Submit at 360/640 in light/dark, preserved dimensions, hidden content opacity, spinner geometry, disabled duplicate activation and failure restoration. Existing rendered tests cover note/upload controls and theme/reference dimensions. Notes and progression tests use controlled delayed replies. Support checkbox/spinner appearance is source-adapted; no claim of measured exact private-asset parity.

Production synthetic tests and native Claude acceptance are deferred until independent review, conversion of stored sessions and deployment. See `array-answer-rollout.md`. Do not deploy this breaking stored-format change alone.
