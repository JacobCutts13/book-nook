# Module interaction verification

Implementation is based on merged PR33 (`009593fa6e64f22683c3ad9ac38ec8ed2b5e24eb`, main merge `56d3f4b`). Its shared controls, composer, keycaps and independent rendered-reference gates remain in use.

## Behavior and latency

Selections open a fixed, viewport-clamped overlay without changing section heights. It chooses the side with room, bounds long content, and repositions on scroll/resize. Displayed/copied quotes use rendered text while writes retain canonical Markdown offsets. Drafts remain in the active editor on another selection; explicit cancellation offers Undo. Saved fragments retain hover/focus previews; only opening a conversation acknowledges its observed reply. Overlapping unread notes retain separate indication.

Question submission immediately says “Saving answer…”, disables duplicate submission, waits for the durable answer, renders grade/rationale, pauses 650 ms, then saves progression and reveals the next module. Reduced motion skips the pause and animation. Summary Continue immediately says “Saving progress…”. Network time remains visible pending time: animation does not remove server/storage latency. The avoidable immediate jump came from `focus()` before `scrollIntoView({behavior:'smooth'})`; focus now uses `preventScroll`. New modules alone fade. Existing notes/feedback remain available. Active notes defer progression; pointer/keyboard/wheel navigation suppresses automatic focus/scroll. Resume reconciles saved answers without replaying animation or requesting another host message.

Citations require click/tap/Enter/Space. Their excerpt scrolls inside a bounded popover; hover/focus alone do nothing. The Practice header is the single question progress count.

## Reproduction

Use a disposable PostgreSQL database, apply `sql/search-knowledge.sql` and `sql/notes.sql`, then run TypeScript and all `scripts/*.test.mjs` with `SUPERVISOR_SEARCH_TEST_URL` set. Run `npm run build`. Tests use the production `buildWidget()` bundle and actual AppBridge transport, Chromium, 360/640 widths, and both themes. `module-interactions.test.mjs` writes product-only screenshots to `/tmp/supervisor-issue34-<width>-<theme>.png`.

Acceptance includes all note fields, canonical offsets/repeated Markdown, copy, IME/repeated shortcuts, Undo/draft protection, no-reflow geometry, overlapping unread replies, real PostgreSQL account isolation and fresh MCP sessions. Delayed requests prove grade-before-reveal for correct and incorrect answers, reduced-motion timing, lost-answer/progress reconciliation and exactly-once final host handoff. Existing server retry compatibility remains tested. Citation tests pass over/focus markers without opening, explicitly activate, scroll long excerpts, resize, and exercise missing/failed originals.

The local F2 round7 README, HTML and three approved screenshots were inspected and compared with the rendered product screenshots. The interaction follows its anchored editor, cancel/save ordering, selection autofocus, keycaps and hover preview. Product controls intentionally retain PR33 support-app primitives (including its green composer focus ring). No private reference assets are included in this repository.

## Host limits

The shared T3 browser's `preview_status` returned `available: false`. Native Claude scrolling/resizing, a real mobile soft keyboard, real IME and screen-reader behavior were not tested; Chromium's AppBridge fixture is distinct evidence. The production endpoint returned 401 for an unauthenticated MCP POST. GitHub's deployments API returned no deployments, and the endpoint exposes no revision, so the PR33 production revision could not be established. This branch is not deployed. The local checkout has no `.invite-signing-key`; deployed authenticated MVP/pilot harnesses were not run. No native or production pass is claimed.

## Recorded local result

On 2026-12-03, `SUPERVISOR_SEARCH_TEST_URL=<disposable local PostgreSQL 15> npm test` passed **42/42**, zero failures/skips; `npm run build` passed. The direct npm test run completed in 26.5 seconds. The normal grade-to-progress-request interval measured 658 ms; reduced motion skipped the reading pause. Opening a note during the pause held progression until it closed (1,160 ms in that run). These are local fixture timings, not production network latency claims. Real choice-text dragging and CDP first-input Japanese composition passed. Product-only captures are `docs/ui-evidence/notes-{360,640}-{light,dark}.png`.
