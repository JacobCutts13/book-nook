# Create modules and answer a question

## Sub-features

Create modules and answer a question.

## How to get to it (user POV)

Ask for a summary followed by a multiple-choice question. Select an answer inside the activity.

## Driving it with the harness

Run `npm run test:mvp`. Check module order, feedback after an answer, and recovery from a lost response without an extra attempt.

## Gotchas

A summary view creates no attempt. Live Claude authors the content only in the native test.

Run `npm test` with Chrome installed to exercise the local module widget through the MCP Apps host bridge. Check the summary and source IDs in the practice request, host refusal and retry, out-of-order answers, and a single continuation when the batch is first completed. In Claude Desktop, switch topics before clicking **Practise this** on the earlier summary. Confirm both generated questions cite that summary’s material, then answer the questions in reverse order and check the final consent or composer interaction.

The local host test also holds two question reads at the same session revision and delivers the earlier save response last. Both grades must remain visible and persisted, with one continuation. An unconfirmed answer can reload its saved grade after another card redraws.
