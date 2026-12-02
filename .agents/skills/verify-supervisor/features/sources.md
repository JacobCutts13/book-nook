# Upload and reopen a PDF

## Sub-features

Upload and reopen a PDF.

## How to get to it (user POV)

Ask Claude to teach from a PDF, open the upload link, choose a chapter, and return to chat.

## Driving it with the harness

Run `npm run test:mvp`. The downloaded original must match the uploaded bytes, and a reference after a blank page must still open page 3.

## Gotchas

A signed link expires after 30 minutes. Another learner must be denied access by source ID.

## PDF attached once in Claude

Run `npm test` for the local HTTP transfer test. It checks concurrent retries and byte-for-byte readback using a local Blob substitute.

For the simulated host, set SUPERVISOR_URL to the full MCP endpoint and supply SUPERVISOR_TOKEN and SUPERVISOR_OTHER_TOKEN for two fresh learners on that deployment. Run `npm run test:transfer`. To exercise target expiry, set SUPERVISOR_EXPIRY_WAIT_MS slightly above the configured target lifetime. The test creates private learner records and reports the fixture digest in unpadded base64url.

The harness discovers the PDF argument, requests a target, sends the original bytes, and repeats the tool call with the returned state. It exercises capability negotiation, digest mismatch, replay, learner isolation, a module reference and stateless resume. See [Anthropic's transfer contract](https://claude.com/docs/connectors/building/files.md).

For live acceptance, install the approved directory listing in a transfer-enabled Claude account with uploads enabled. Start a fresh chat, attach `scripts/fixtures/library.pdf` once, ask “teach me about this file”, and approve the transfer. Open the generated module's source reference, download the original, and compare its SHA-256 with the fixture using `shasum -a 256` on both files. In another fresh chat ask to resume and check the same module and source. Record the approval prompt, page, digest and resumed module. Report simulated host and live Claude results separately.

Directory review also checks titles and permission hints on every listed tool. The local native upload test checks both tool lists and exercises the browser form with omitted and null file arguments.

For signed-in acceptance use a new synthetic learner and a uniquely marked one-page PDF. Record its filename, page-one marker and SHA-256 before attaching it. Ask “Use Supervisor to teach me from the attached PDF. Save a summary with a page reference.” Approve the tool and file transfer when prompted and record the consent shown. Check the marker in the summary, open the source on page one, download the original and hash it. Start a fresh chat on the same account and ask “Use Supervisor to reopen my latest saved module and show its source.” Match the module, page and marker without attaching anything again. Keep tokens and signed links out of evidence.
