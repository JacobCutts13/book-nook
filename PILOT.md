# Supervisor MCP pilot

## Current release

The PDF and module workflow is described in [MVP.md](MVP.md). In a fresh chat ask Supervisor for a PDF upload. Use a text-based chapter up to 3 MiB and 100 pages. Upload and evidence links expire after 30 minutes and grant access to whoever holds the link. Return to the same chat after uploading. Claude reads the source and creates a summary, questions, or both. In a later chat ask to show your saved modules and recent answers. If an existing desktop installation only lists the old chapter tools, restart Claude Desktop to refresh discovery.

Run `npm test` for credential-free MCP behavior checks. After building, run `npm run test:mvp` for the deployed PDF, module, and browser flow and `npm run test:pilot` for the original chapter flow and packaged relay. The deployed checks require Chrome and the matching signing key and use synthetic learners.

## Original chapter pilot

One private study session per pilot credential. The host can generate a deck from chapter text supplied in the conversation and call `save_chapter` before the first saved answer. The sample is available immediately. A correct answer advances, a miss selects a fresh question on the same skill, and completion survives a restart. The standalone website is still a separate prototype.

The remote endpoint is `https://supervisor-jacobcutts.vercel.app/api/mcp`. Its bearer credential identifies the learner. The server stores the deck, evidence quotes and selected answers in a private Vercel Blob. It discards the full input chapter after validation. Writes use conditional creation or ETag comparison. The widget reloads authoritative state after an ambiguous write. A revision and deck fingerprint keep stale tabs from answering a different question. The pilot has no background model calls.

## Installation and test credentials

Build with `npm ci && npm run build` (Node 22.12+ and zip). Download [the Claude Desktop extension](https://supervisor-jacobcutts.vercel.app/supervisor.mcpb), open it in Claude Desktop, and enter a personal pilot token in its sensitive setting. The online relay targets the production Supervisor endpoint. Keep tokens out of conversations and issues.

For a separate deployment, connect a private Blob store to Vercel, set PILOT_KEY to a random signing key and change the relay endpoint. On the organizer's machine, keep that key in a private ignored file named .invite-signing-key and run `node scripts/issue-token.mjs .invite-learner-name`. A token grants access to one session. Rotating the signing key revokes all tokens. Per-user revocation and OAuth are future requirements for public distribution.

## End-to-end tests

Run `npm run test:pilot` against the deployed pilot using the matching local signing key and installed Chrome. It creates fresh synthetic learner records in the private store.

| Scenario                                | Pass condition                                                                                                                                                                                                          |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication and isolation            | Anonymous calls fail. A second credential opens its own untouched sample.                                                                                                                                               |
| Chapter import                          | An exact supporting quote is required. A saved custom chapter opens in another client.                                                                                                                                  |
| Duplicate, stale and concurrent answers | Retrying the same answer advances once. A stale choice, a changed deck or an invalid option cannot overwrite the result.                                                                                                |
| Interrupted network                     | Drop the response after the server commits. Reload from the widget and land on the correct follow-up.                                                                                                                   |
| Cold client and process                 | Close both HTTP clients, open the packaged stdio relay, finish the quiz, restart the relay, and retrieve the completed session.                                                                                         |
| Server redeploy                         | Save a wrong answer with a dedicated probe token, deploy a new build, and resume the same pending retry in a fresh Claude conversation.                                                                                 |
| Rendering                               | Load the served UI resource in a sandboxed iframe with the SDK host bridge, answer at phone width, destroy the iframe and resume.                                                                                       |
| Desktop distribution                    | Validate the manifest, open the downloaded package in Claude Desktop, check the install preview, configure a dedicated token, then restart the app and resume. Record actual host results separately from SDK evidence. |

## Original pilot release gates

On the learner’s own phone, time installation through first answer. In another chat, ask to continue, verify the same follow-up, then try a second chapter. The pilot deliberately supports a single saved session, so the second chapter currently needs a fresh credential. Check the native share/upload path, expired or revoked credentials, host tool consent, text-only fallback and accessible focus/reading order before wider distribution. Test ChatGPT separately after adding account linking compatible with its connector flow. No feedback or study data is shared between the web-room invitation and an MCP token.

## Verified in Claude Desktop

On December 1, 2026, the installed Supervisor extension supplied a private upload link in a real Claude conversation. A synthetic calendar PDF uploaded through that link. Claude read page 1 and displayed a summary and a multiple-choice question in one activity. Selecting the January distractor showed feedback. In a fresh chat, Claude recalled that exact choice and displayed a different question about where the leap day falls.

The deployed automated test also verifies byte-for-byte original retrieval, page numbering after a blank page, a lost response after a saved answer, and isolation between two learners. A trial with a learner using their own material is still pending.

### Learner OAuth for the hosted connector

Supervisor acts as the OAuth protected resource. Configure an HTTPS authorization server that manages learner accounts, sign-in, consent, authorization codes with S256 PKCE, and refresh tokens. The directory supports a pre-registered confidential Claude client (the `oauth_anthropic_creds` option). Register its exact redirect URI `https://claude.ai/api/mcp/auth_callback` and supply its credentials through the directory developer portal when submitting. Claude Code requires separate client registration and loopback redirect support. Provider setup and a live Claude connection are deployment prerequisites. See [Anthropic's authentication requirements](https://claude.com/docs/connectors/building/authentication.md).

Set these Vercel variables together, alongside the existing private Blob credentials and `PILOT_KEY`:

- `SUPERVISOR_ORIGIN` is the public HTTPS origin. The OAuth resource and required audience are that origin plus `/api/mcp`.
- `OAUTH_ISSUER` is the exact authorization server issuer, including its trailing slash if present. The provider must publish OAuth or OpenID discovery metadata and accept the MCP resource indicator during authorization and token exchange.
- `OAUTH_JWKS_URL` is the provider's trusted HTTPS public signing key endpoint.
- `OAUTH_SCOPE` is one provider-defined delegated permission for this resource. Grant it only to signed-in learners. Disable machine grants for this audience. Configure RS256 signed JWT access tokens with type `at+jwt`, the exact audience, stable non-reassigned learner `sub`, `client_id`, `iat`, `exp`, and a space-delimited `scope` claim. Advertise `offline_access` for refresh if your provider requires it.

An unauthenticated MCP request returns a 401 pointing Claude to the protected resource metadata. Supervisor uses the verified issuer and subject to select private sessions and files. Keep the issuer and subject mapping stable across deployments. Pilot invite holders retain access to their original data with the same bearer. Signing in with OAuth creates a separate learner identity, including for someone who already has a pilot invite. No migration or account linking runs.

Run `npm test` for the local SDK authorization-code and refresh test. Before directory submission, connect the deployed URL as a custom connector with the registered credentials. Sign in as two distinct test learners, save a private source under one, check the other learner's library, and reconnect the first to confirm persistence.
