# Create modules and answer a question

## How to get to it (user POV)

Ask for study modules. A new batch reveals its first module only. Choose **Continue** after a summary or after checking a question (including an incorrect answer). Each Continue saves progress before revealing and focusing the next module. Earlier cards remain usable for sources, notes and retries. Reopen study in a fresh chat to restore the reveal position and saved feedback.

The final Continue requests another batch only once. If the host refuses or cannot confirm delivery, continue in chat. Reopening and retrying an uncertain save never automatically resend a host message. There is no fixed question count or teaching policy.

## Driving it with the harness

Run `npm test` with Chromium installed. With disposable PostgreSQL, apply `sql/search-knowledge.sql` and `sql/notes.sql`, then set `SUPERVISOR_SEARCH_TEST_URL` for the full run. Browser tests drive summary → lost Continue response → retry → incorrect answer → lost answer response → reload → fresh-session resume → next question → explicit final Continue. Assert one reveal, no duplicate attempt, one host message, retained sources and earlier question retries. Server tests force concurrent writes and verify both grades survive, legacy batches resume through the last saved answer, and concurrent final Continue calls issue only one message claim.

The theme test exercises 360/640 px, keyboard radio changes and Enter submission, live host themes, OS fallback and long choices. The progression test uses reduced motion. Note tests exercise mouse selection, keyboard selection across emphasis, pre-existing raw-text offsets on the second repeated phrase, overlapping notes, fresh MCP sessions, replies and ownership against PostgreSQL.

Markdown supports headings, paragraphs, emphasis, strong text, lists, blockquotes and HTTP(S) links. HTML is displayed as text; executable URLs are not linked. Unsupported constructs remain literal source text. Note offsets and quotes always refer to original Markdown, including formatting crossed by a selection. A note entirely on hidden formatting remains accessible via a separate button.

## Host and integration acceptance

Run `npm run test:mvp` and `npm run test:pilot` only with the matching ignored `.invite-signing-key`; the deployed revision must match before calling their results evidence for a branch. Native Claude acceptance must separately verify host scrolling/resizing and upload-to-first-module. Never seed a personal learner account for verification.

PR24 owns the upload app and its single finalized-source handoff. This renderer consumes the resulting `create_modules` response directly without another upload or practice action. PR27 owns citation UI: attach `citations(...)` as a sibling after `div.markdown` for a summary or after the prompt heading for a question, outside note-bound content. Do not force the summary block to `display:inline`. Preserve `knowledgeSourceRefs` and the evidence metadata maps unchanged.

## Resume compatibility

`resume_study` and `show_module` use the same renderer, notes and attempts. New batches persist explicit Continue IDs. Older batches without that field retain access through their last answered question; no fabricated attempts are written. Empty and failed-upload sessions show honest guidance without sample content. Existing chapter records remain stored unchanged.

## Module source citations

At the end of the summary or question prompt, hover or focus a numbered source marker for a preview; click or tap to keep it open. Tab reaches **Open original** and **Close**; Escape closes and returns focus. The preview shows the document title, physical page and up to 1,200 characters taken directly from that stored PDF page. A validated stored snippet locates the excerpt when present; module prose is never used as evidence. Blank excerpts and inaccessible sources have explicit unavailable states. Original-link failures stay in the preview. Multiple references, including references to the same page, remain separate markers.

`npm test` covers owned PDF provenance, duplicate-page references, stale foreign source IDs, deleted sources, widget-only signed links, keyboard focus/Tab/Escape, hover versus persistent previews, touch targets, 360/640 px, host theme changes, resized host frames, missing excerpts and failed link opening. With disposable PostgreSQL, the repeated-passage note test verifies offsets 10–19, copied quote, mouse/keyboard highlight reopening, unread replies and a fresh MCP session with citation controls present. `npm run test:mvp` additionally downloads the signed original and checks page 3 and the original PDF bytes; it requires the deployment signing key and a deployed revision containing these changes.

For Markdown integration, render citations as siblings of the note-bound text span, inside the content block, never inside the text used for passage offsets. The metadata maps `evidencePreviews` and `evidenceUrls` use module ID and existing reference order. Citation controls have no text nodes containing their number, so the visual decoration does not enter copied passage text.

## Shared control rendering

Changes to module, note, citation or upload controls require `scripts/ui-rendered.test.mjs` (included in `npm test`) and measurement/screenshot evidence via `SUPERVISOR_UI_EVIDENCE`. Reference mapping and explicitly outstanding comparisons: `docs/ui-reference.md`. The harness must load `buildWidget()` through `mountActivity`; its font, scoped CSS, theme and shared-control assertions protect against unstyled harness false positives.

The gate now compares against independently captured `scripts/fixtures/support-controls.json` and `support-composer.json`, including primary/secondary pressed and focus states, keycaps, and composer focus. A rendered mutation check must reject a deliberate radius deviation. Reference capture provenance and reproduction are in `docs/ui-reference.md`. Database-backed notes/anchor/read-state checks should run with `SUPERVISOR_SEARCH_TEST_URL`, as in CI; record any unavailable database explicitly.
