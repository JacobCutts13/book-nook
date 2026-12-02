import { accountDeleted } from "./account.js";
import { isLegacyRequest } from "@modelcontextprotocol/server";
import { toNodeHandler, toWebRequest } from "@modelcontextprotocol/node";
import { modernHandler } from "./modern-http.js";
import { challenge, authenticateUser, origin } from "./auth.js";
import { readFileSync } from "node:fs";
import { get, put } from "@vercel/blob";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createSourceAccess } from "./sources.js";
import { createServer } from "./server.js";
import { initial, type Session } from "./state.js";
export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
) {
  res.setHeader("Cache-Control", "private, no-store");
  const key = process.env.PILOT_KEY;
  const userId = key && await authenticateUser(req.headers.authorization, key);
  if (!key || !userId) {
    res.writeHead(401, { "WWW-Authenticate": challenge }).end();
    return;
  }
  if (req.method !== "POST") {
    res.writeHead(405, { Allow: "POST" }).end();
    return;
  }
  if (await accountDeleted(userId)) {
    res.writeHead(401, { "WWW-Authenticate": challenge }).end();
    return;
  }
  const path = "sessions/" + userId + ".json";
  const origin =
    process.env.SUPERVISOR_ORIGIN ??
    (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL
      ? "https://" + process.env.VERCEL_URL
      : "https://supervisor-jacobcutts.vercel.app");
  const server = createServer(
    {
      async load() {
        // Compressed JSON has a weak ETag, which Blob rejects for conditional writes.
        const blob = await get(path, {
          access: "private",
          useCache: false,
          headers: { "accept-encoding": "identity" },
        });
        if (!blob) return { session: initial() };
        if (blob.statusCode !== 200) throw Error("Could not load session");
        return {
          session: JSON.parse(
            await new Response(blob.stream).text(),
          ) as Session,
          etag: blob.blob.etag,
        };
      },
      async save(s, etag) {
        await put(path, JSON.stringify(s), {
          access: "private",
          addRandomSuffix: false,
          allowOverwrite: Boolean(etag),
          ...(etag ? { ifMatch: etag } : {}),
          contentType: "application/json",
        });
      },
    },
    readFileSync(process.cwd() + "/study-widget.html", "utf8"),
    createSourceAccess(userId, key, origin),
  );
  const probe = await toWebRequest(req, req.body);
  let body: unknown;
  try {
    body = req.body ?? (await probe.json());
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (!(await isLegacyRequest(probe, body))) {
    const modern = modernHandler(server, userId, key, origin);
    try {
      await toNodeHandler(modern)(req, res, body);
    } finally {
      await modern.close();
      await server.close();
    }
    return;
  }
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  } finally {
    await server.close();
  }
}
