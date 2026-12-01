import { isLegacyRequest } from "@modelcontextprotocol/server";
import { toNodeHandler, toWebRequest } from "@modelcontextprotocol/node";
import { modernHandler } from "./modern-http.js";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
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
  const token = req.headers.authorization?.match(
    /^Bearer ([a-f0-9]{32})\.([a-f0-9]{64})$/i,
  );
  const key = process.env.PILOT_KEY;
  if (
    !key ||
    !token ||
    !timingSafeEqual(
      createHmac("sha256", key).update(token[1]).digest(),
      Buffer.from(token[2], "hex"),
    )
  ) {
    res.writeHead(401).end();
    return;
  }
  if (req.method !== "POST") {
    res.writeHead(405, { Allow: "POST" }).end();
    return;
  }
  const owner = createHash("sha256").update(token[1]).digest("hex");
  const path = "sessions/" + owner + ".json";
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
    createSourceAccess(owner, key, origin),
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
    const modern = modernHandler(server, owner, key, origin);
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
