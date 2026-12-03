# Create modules and answer a question

## Sub-features

Create modules and answer a question.

## How to get to it (user POV)

Ask for a summary followed by a multiple-choice question. Select a radio card, change your selection if needed, then choose **Check answer**. The saved grade identifies your answer and the correct answer.

## Driving it with the harness

Run `npm run test:mvp`. Check module order, feedback after an answer, and recovery from a lost response without an extra attempt.

## Gotchas

A summary view creates no attempt. Live Claude authors the content only in the native test.

Run `npm test` with Chrome installed to exercise the local module widget through the MCP Apps host bridge. Check the summary and source IDs in the practice request, host refusal and retry, out-of-order answers, and a single continuation when the batch is first completed. In Claude Desktop, switch topics before clicking **Practise this** on the earlier summary. Confirm both generated questions cite that summary’s material, then answer the questions in reverse order and check the final consent or composer interaction.

The local Chrome tests exercise long answers at 360 and 640 px, opposite host and OS color schemes, live host theme changes before and after grading, and the OS fallback.

The local host test also holds two question reads at the same session revision and delivers the earlier save response last. Both grades must remain visible and persisted, with one continuation. An unconfirmed answer can reload its saved grade after another card redraws.

For passage notes, apply the search and notes SQL files to disposable PostgreSQL and set `SUPERVISOR_SEARCH_TEST_URL` before running `npm test`. The local Chrome host opens a repeated passage at narrow width, saves the second occurrence, and reopens the exchange from a new MCP session. For native acceptance, save a note in the module, return to study in a fresh chat, and ask the agent to address it. Open the highlight and check the saved reply. Record which application revision the host used.

## Resume compatibility

`resume_study` and `show_module` display the latest saved modules using the same renderer, including notes and attempts. A fresh or failed-upload session has an empty module library and browser-upload guidance; it never receives sample nursing material. `save_chapter` is retired. Existing chapter decks and answers remain stored unchanged, and old answer requests remain compatible, but chapter quizzes are no longer rendered. No source references are fabricated to migrate them.

## Module source citations

At the end of the summary or question prompt, hover or focus a numbered source marker for a preview; click or tap to keep it open. Tab reaches **Open original** and **Close**; Escape closes and returns focus. The preview shows the document title, physical page and up to 1,200 characters taken directly from that stored PDF page. A validated stored snippet locates the excerpt when present; module prose is never used as evidence. Blank excerpts and inaccessible sources have explicit unavailable states. Original-link failures stay in the preview. Multiple references, including references to the same page, remain separate markers.

`npm test` covers owned PDF provenance, duplicate-page references, stale foreign source IDs, deleted sources, widget-only signed links, keyboard focus/Tab/Escape, hover versus persistent previews, touch targets, 360/640 px, host theme changes, resized host frames, missing excerpts and failed link opening. With disposable PostgreSQL, the repeated-passage note test verifies offsets 10–19, copied quote, mouse/keyboard highlight reopening, unread replies and a fresh MCP session with citation controls present. `npm run test:mvp` additionally downloads the signed original and checks page 3 and the original PDF bytes; it requires the deployment signing key and a deployed revision containing these changes.

For Markdown integration, render citations as siblings of the note-bound text span, inside the content block, never inside the text used for passage offsets. The metadata maps `evidencePreviews` and `evidenceUrls` use module ID and existing reference order. Citation controls have no text nodes containing their number, so the visual decoration does not enter copied passage text.
