# Array answer rollout

Modules use `correctIndices: number[]`; attempts use `choiceIndices: number[]`. Both are nonempty, unique, valid zero-based choice indexes, sorted numerically at tool input. Grading requires exact set equality. An attempt ID replay with reordered selections returns the saved attempt; changed selections fail. Answer keys remain widget-only metadata until an attempt exists.

A single correct option uses immediate action rows. Several correct options use checkbox rows and explicit Submit, disabled while empty. Feedback distinguishes correct selections, missed correct answers and wrong selections. Choice text and rationale remain unchanged so note anchors remain valid.

## Stored-data transition (not executed)

Existing private Blob `sessions/<userId>.json` module batches and attempts contain scalar selections. Deploying without converting these records is unsafe. The runtime intentionally accepts only the new format. Existing chapter records use their separate schema and remain supported; deleting that capability is not required for module arrays.

1. Obtain independent code review and review the export/migration manifest before production writes. Pause all session writers, including already-open widgets. Export every session with its path, ETag and SHA-256 into a restricted backup. Inventory module counts, attempt IDs, users, source references and note anchors. Keep the previous deployment available for rollback.
2. From the reviewed export manifest, pass the two source field names as CLI arguments to `node scripts/migrate-module-arrays.mjs input.json output.json source-answer-field source-selection-field`. This offline command never connects to production, refuses overwrites and rejects unexpected data. It converts only module answer fields and attempts, and recomputes batch fingerprints. Sessions without modules pass through. Chapter records, users, source references, IDs, timestamps and notes are preserved.
3. Review a complete structural diff: only the two scalar-to-array transformations and batch fingerprints may differ. Verify unchanged module/attempt counts and IDs, all references resolve, indexes are valid, and every original attempt retains its grade. Test converted copies with fresh resume, same-ID replay and notes. Retain original exports unchanged.
4. With writers still paused, upload reviewed outputs using original ETags as conditional writes. Abort on any conflict; do not overwrite concurrent changes. Deploy the reviewed revision only after all records validate. Rebuild derived search entries if their exported content includes module answer fields. No source documents or SQL note records need conversion.
5. Resume traffic, run synthetic single/multiple-answer persistence and fresh-chat resume checks, then inspect errors. Roll back code and restore original session exports together while writers are paused if needed. Never purge learner data.

No production migration, deployment or native-host verification has been performed by this change. Runtime fallbacks and dual-format parsing are deliberately absent.
