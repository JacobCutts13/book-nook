# Upload and reopen a PDF

## Sub-features

Upload and reopen a PDF.

## How to get to it (user POV)

Ask Claude to teach from a PDF, open the upload link, choose a chapter, and return to chat.

## Driving it with the harness

Run `npm run test:mvp`. The downloaded original must match the uploaded bytes, and a reference after a blank page must still open page 3.

## Gotchas

A signed link expires after 30 minutes. Another learner must be denied access by source ID.

For a native attachment, run `npm test`. The HTTP test negotiates MCP 2026-07-28, sends a synthetic PDF to the signed target, retries concurrently, and compares the private original byte for byte using a local Blob substitute. On an approved Claude directory installation, attach the PDF once, approve the transfer, and open its source reference in a fresh chat.
