# Upload and reopen a PDF

## Sub-features

Upload and reopen a PDF.

## How to get to it (user POV)

Ask Claude to teach from a PDF, open the upload link, choose a chapter, and return to chat.

## Driving it with the harness

Run `npm run test:mvp`. The downloaded original must match the uploaded bytes, and a reference after a blank page must still open page 3.

## Gotchas

A signed link expires after 30 minutes. Another learner must be denied access by source ID.
