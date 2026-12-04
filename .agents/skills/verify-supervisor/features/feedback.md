# Explicit product feedback

Run `SUPERVISOR_FEEDBACK_TEST_URL=<disposable PostgreSQL URL> node --test scripts/feedback.test.mjs` for model discovery, strict input validation, authenticated account isolation, durable retry receipts, limits and uncertain GitHub creation recovery. GitHub is mocked; no publication occurs.

Run the operator steps in FEEDBACK.md only against synthetic reports when verifying manually. HTTP host instructions and stdio relay instructions tell the host to report explicit product feedback, acknowledge the actual receipt, then continue teaching. Native Claude acceptance remains a separate manual check; do not confuse a local MCP test with native-host verification.
