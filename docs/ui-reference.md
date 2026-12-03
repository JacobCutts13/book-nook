# Shared widget controls

Reference checkout: support-app `d09249a446d3094c2bc5da31118818efdc85aa21`; Supervisor base `52085c100d826e9db8486be012e8f6ec5e7baab7`. Reference paths below are relative to support-app. No private font or icon assets were copied.

| Reference | Shared implementation | Observable contract |
| --- | --- | --- |
| components/ai-assistant/aiAssistantComposer.css.ts | pilot/ui.css `.ui-composer`, `.ui-toolbar` | 8px input inset/radius, 6px toolbar inset, 60px minimum/30vh maximum, unconditional content sizing, green focus wrapper |
| components/ui-library/button.css.ts | pilot/ui.ts `actionButton`, pilot/ui.css | 28px desktop, 6px radius, 14px type, 5px vertical/8px right/6px icon-side inset, distinct primary hover/pressed/disabled/loading/focus |
| ui/Kbd/Kbd.css.ts | pilot/ui.css `kbd` | small 16px minimum width/height, 10px type, 4px radius, disabled and on-solid states |
| ui/theme/theme.ts, theme.css.ts, colors/colors.css | pilot/ui.css semantic custom properties | base/muted/solid/on-solid text and surfaces; green composer focus; theme-dependent elevation |
| packages/mcp-app-host/connectToHost.ts | pilot/widget.ts | host theme at connection and on context updates; Supervisor additionally applies SDK host style/font variables |

The actual support Storybook `app-components-button--all-variants-and-sizes` was measured on 2026-12-03. Small primary buttons measured 28px height, 6px radius, 5px 8px padding; with left icon the left inset was 6px. Primary light fill was rgb(31,31,40), disabled rgb(140,140,155). Screenshot: `/Users/jacobcutts/.t3/userdata/browser-artifacts/browser-screenshot-localhost-mx7yp76z-59fa6591.png`.

Direct component reuse requires support-app's React, Vanilla Extract, theme and private icon dependency graph. The widget instead shares one DOM action constructor and stylesheet across modules, notes, source popovers and upload. Citation numbers are intentionally compact reference controls, not labelled action buttons. Coarse pointers retain 44px targets. Learning grading and progressive history remain Supervisor-specific.

Inter is the existing bundled `@fontsource-variable/inter` font with embedded license; host typography can override it. Original SVG symbols provide consistent geometry without redistributing private icons. They are not exact support-app artwork. This implementation does not claim pixel parity: secondary elevation, primary hover elevation, platform font rendering and host-supplied styles remain legitimate comparison points for independent review. No new answer type or persistence schema is introduced.

## Regression evidence

`npm test` runs `scripts/ui-rendered.test.mjs`: production `buildWidget()`, real AppBridge/PostMessageTransport, deterministic synthetic module and source preview, notes capability metadata. It fails if scoped CSS, loaded Inter, viewport metadata, theme hook or shared action classes are missing. It measures buttons/keycaps/citations and checks multiline toolbar focus, hover/focus, pending disable, save errors/draft retention and theme switching at 360/640 in both themes. Existing keyboard and persistence suites remain in place.

Run `SUPERVISOR_UI_EVIDENCE=/tmp/supervisor-ui-evidence node --test scripts/ui-rendered.test.mjs` to save four screenshots and measurement JSON files. These are local synthetic evidence, not a deployed/native-host acceptance claim. Screenshot inspection caught a class replacement that removed shared chrome; the gate now explicitly catches it. No broad screenshot similarity threshold is used.

Remaining acceptance work: full support-reference state matrix at matching sizes/themes; native Claude host/theme validation; coarse-pointer citation collision/focus-return matrix; upload picker/drop/loading/error matrix through the production build; exact secondary elevation parity and all semantic feedback mappings. This is the shared-control implementation slice, not completion of those broader acceptance items.

Recorded implementation run: Node 22.22.2, Chromium headless, macOS; `npm test` passed 21 tests with 5 environment-dependent database cases skipped, zero failures; `npm run build` passed. Committed synthetic screenshots/measurements are in `docs/ui-evidence/`. Additional rendered tests cover 44px coarse-pointer actions/citations, phone popover containment and production upload empty-file validation. Outer host viewport metadata is now included so mobile tests use the requested CSS viewport.
