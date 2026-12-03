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
