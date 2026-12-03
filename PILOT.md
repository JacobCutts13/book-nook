# Supervisor MCP pilot

## Connect from Claude for browser uploads

The remote connector is for learners with a Supervisor account on the configured authorization provider. Hosted OAuth setup is pending. Once available, add a custom connector in Claude using `https://supervisor-jacobcutts.vercel.app/api/mcp`, select Connect, and sign in to your learner account. Enable Supervisor in your conversation.

Ask “Teach me from a PDF.” Follow the private upload link with a text-based PDF of up to 3 MiB and 100 pages. Then ask “Summarize the chapter and cite the pages.” Ask for a practice question, answer in the activity, and open its source reference. In a fresh conversation with the same account, ask “Show my saved modules and my last answer.”

To send an attachment directly from chat, install Supervisor from its published directory listing once available. Claude requires the listing, an approved upload host, and file transfers enabled for the test account. See [Claude’s file-transfer requirements](https://claude.com/docs/connectors/building/files.md).

## Current release

The PDF and module workflow is described in [MVP.md](MVP.md). In a fresh chat ask Supervisor for a PDF upload. Use a text-based chapter up to 3 MiB and 100 pages. Upload and evidence links expire after 30 minutes and grant access to whoever holds the link. Return to the same chat after uploading. Claude reads the source and creates a summary, questions, or both. In a later chat ask to show your saved modules and recent answers. If an existing desktop installation only lists the old chapter tools, restart Claude Desktop to refresh discovery.

Run `npm test` for credential-free MCP behavior checks. After building, run `npm run test:mvp` for the deployed PDF, module, and browser flow and `npm run test:pilot` for the original chapter flow and packaged relay. The deployed checks require Chrome and the matching signing key and use synthetic learners.

## Original chapter pilot

One private study session per pilot credential. The host can generate a deck from chapter text supplied in the conversation and call `save_chapter` before the first saved answer. The sample is available immediately. A correct answer advances, a miss selects a fresh question on the same skill, and completion survives a restart. The standalone website is still a separate prototype.

The remote endpoint is `https://supervisor-jacobcutts.vercel.app/api/mcp`. Its bearer credential identifies the learner. The server stores the deck, evidence quotes and selected answers in a private Vercel Blob. It discards the full input chapter after validation. Writes use conditional creation or ETag comparison. The widget reloads authoritative state after an ambiguous write. A revision and deck fingerprint keep stale tabs from answering a different question. The pilot has no background model calls.

## Installation and test credentials

Build with `npm ci && npm run build` (Node 22.12+ and zip). Download [the Claude Desktop extension](https://supervisor-jacobcutts.vercel.app/supervisor.mcpb), open it in Claude Desktop, and enter a personal pilot token in its sensitive setting. The online relay targets the production Supervisor endpoint. Keep tokens out of conversations and issues.

For a separate deployment, connect a private Blob store to Vercel, set PILOT_KEY to a random signing key and change the relay endpoint. On the organizer's machine, keep that key in a private ignored file named .invite-signing-key and run `node scripts/issue-token.mjs .invite-learner-name`. A token grants access to one session. Rotating the signing key revokes all tokens. These instructions apply to manually issued pilot tokens.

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

## Search saved knowledge

Set `DATABASE_URL` to a private PostgreSQL database reachable from the MCP function. Apply the search schema before enabling search. Use credentials restricted to the pilot database and follow the provider’s TLS configuration. Original PDFs stay in private Blob storage. PostgreSQL holds extracted passages and titles. Upload, module creation and resume continue to use their existing stores.

For a rolling upgrade on PostgreSQL 15+, apply `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f sql/search-knowledge.sql` using the schema owner. This adds an automatically updatable, security-invoker view over the existing table. If runtime and erasure roles differ from the schema owner, grant each its required view privileges (SELECT/INSERT/DELETE for search, SELECT/DELETE for erasure) in the same transaction as view creation. Retain each role’s existing underlying table privileges. Roll application and operator scripts normally. Older revisions keep using the physical column. New revisions resolve the view once per operation and use the existing table when the view has yet to be created. On a fresh database, install the schema before enabling search.

To roll back, redeploy the previous application and scripts. Leave the view in place while requests finish and for future redeployments. If removing it, wait until all callers using it have retired. Both versions issue the same signed source-link wire format and use the same digest and storage paths. No record rewrite or maintenance window is required.

For local verification, start PostgreSQL, install Chrome (used to make a synthetic two-page PDF), then run:

```sh
createdb supervisor_search_test
export SUPERVISOR_SEARCH_TEST_URL=postgresql:///supervisor_search_test
psql "$SUPERVISOR_SEARCH_TEST_URL" -v ON_ERROR_STOP=1 -f sql/search-knowledge.sql -f sql/notes.sql
npm ci
npm test
```

On search, the server lists the authenticated learner’s published manifests and indexes missing PDFs, including those uploaded before deployment. Each immutable source publishes all its chunks in one transaction. A failed source is reported in `unavailableSourceIds` and retried on the next search. To rebuild one source, delete its derived rows through document_chunk_by_user by user_id and source_id and search again. Saved module refs address the original PDF and physical page. The server advertises search only when DATABASE_URL is configured. If Blob listing fails, search returns previously indexed results with `sourceListingUnavailable: true`. Reapply the schema when upgrading an older chunk index. The next successful source read replaces its legacy chunks with normalized page offsets.

English PostgreSQL full-text search groups up to three passages per source with a total limit of 30 passages. Use short topic keywords. Modules match by visible summary, prompt or choices, or by a matching cited passage. The pilot keeps modules in the learner’s session and has no archive operation. Plain’s indexed-document schema likewise retains a knowledge-source ID on derived records. This pilot uses its existing immutable Blob source ID and avoids moving sessions or attempts.

### Local retrieval evidence

The integration test uses synthetic material, Chrome PDF generation, the pilot PDF extractor, an in-memory source store and MCP client, and real PostgreSQL. The source is titled “Week Four”. A title-filter-then-read baseline found two pages for “Week Four” and zero for “cannulas”. Indexed search for “cannulas” found the exact passage “Cannulas appear in the equipment inventory.” on page 2. It returned the module matching both text and citation once, the citation-only module once, and omitted the module citing page 1. “layout” matched the third module by its own text. “astronomy” and the second learner’s “cannulas” query returned no results. The test also repeats indexing after a failed source read and rebuilds indexed rows while preserving saved module IDs and refs.

The local PostgreSQL integration also searches 11 newly indexed five-page synthetic PDFs. One local run took 83 ms cold and 9 ms warm, with in-memory PDF storage and the extractor already loaded. Cold requests list manifests, then fetch, extract and commit missing files sequentially. Remote Blob and database latency, larger chapters and runtime startup add to that cost. A request can exceed its serverless deadline before returning results. Completed source transactions survive a retry. The three-per-source and 30-total caps apply to displayed passages. Module lookup considers matching chunks on all cited pages, so its memory use grows with the matching cited material.

Production PostgreSQL provisioning, schema application, credentials, live private Blob listing, and hosted end-to-end search remain deployment checks.

### Learner OAuth for the hosted connector

Supervisor acts as the OAuth protected resource. Configure an HTTPS authorization server that manages learner accounts, sign-in, consent, authorization codes with S256 PKCE, and refresh tokens. The directory supports a pre-registered confidential Claude client (the `oauth_anthropic_creds` option). Register its exact redirect URI `https://claude.ai/api/mcp/auth_callback` and supply its credentials through the directory developer portal when submitting. Claude Code requires separate client registration and loopback redirect support. Provider setup and a live Claude connection are deployment prerequisites. See [Anthropic's authentication requirements](https://claude.com/docs/connectors/building/authentication.md).

Set these Vercel variables together, alongside the existing private Blob credentials and `PILOT_KEY`:

- `SUPERVISOR_ORIGIN` is the public HTTPS origin. The OAuth resource and required audience are that origin plus `/api/mcp`.
- `OAUTH_ISSUER` is the exact authorization server issuer, including its trailing slash if present. The provider must publish OAuth or OpenID discovery metadata and accept the MCP resource indicator during authorization and token exchange.
- `OAUTH_JWKS_URL` is the provider's trusted HTTPS public signing key endpoint.
- `OAUTH_SCOPE` is one provider-defined delegated permission for this resource. Grant it only to signed-in learners. Disable machine grants for this audience. Configure RS256 signed JWT access tokens with type `at+jwt`, the exact audience, stable non-reassigned learner `sub`, `client_id`, `iat`, `exp`, and a space-delimited `scope` claim. Advertise `offline_access` for refresh if your provider requires it.

An unauthenticated MCP request returns a 401 pointing Claude to the protected resource metadata. Supervisor uses the verified issuer and subject to select private sessions and files. Keep the issuer and subject mapping stable across deployments. Pilot invite holders retain access to their original data with the same bearer. Signing in with OAuth creates a separate learner identity, including for someone who already has a pilot invite. No migration or account linking runs.

Run `npm test` for the local SDK authorization-code and refresh test. Before directory submission, connect the deployed URL as a custom connector with the registered credentials. Sign in as two distinct test learners, save a private source under one, check the other learner's library, and reconnect the first to confirm persistence.

#### Provision the dedicated Auth0 tenant

1. The account owner must review the terms shown during signup before provisioning can continue. In the dedicated Free tenant, enable **Resource Parameter Compatibility Profile** under Settings → Advanced. Claude sends the MCP URL as `resource`. This setting lets Auth0 select the API by that identifier. [Auth0 MCP audience configuration](https://support.auth0.com/center/s/article/mcp-audience-error-with-auth0)
2. Register an API with identifier `https://supervisor-jacobcutts.vercel.app/api/mcp`, permission `study`, RS256 signing, **Allow Offline Access**, and the **RFC 9068** access token profile (`rfc9068_profile`). This profile supplies the verifier’s `client_id` claim. Leave machine-to-machine grants disabled for this API. [Auth0 access token profiles](https://auth0.com/docs/secure/tokens/access-tokens/access-token-profiles)
3. Register Claude as a Regular Web Application with the exact hosted callback above. Enable the learner login connection, Authorization Code and Refresh Token grants, and configure confidential client authentication to match Claude. Keep the client secret in the host’s credential store.
4. In Vercel Production, set `SUPERVISOR_ORIGIN=https://supervisor-jacobcutts.vercel.app`, `OAUTH_SCOPE=study`, and copy `issuer` and `jwks_uri` from the tenant’s HTTPS OpenID discovery document to `OAUTH_ISSUER` and `OAUTH_JWKS_URL`. Redeploy. Check that the unauthenticated MCP challenge links to metadata containing the exact resource and issuer. During hosted acceptance, request `study offline_access`, confirm refresh works, reopen learner A’s saved source after reconnecting, and verify learner B cannot access it.
