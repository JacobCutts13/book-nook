import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { get, put } from "@vercel/blob";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { IncomingMessage, ServerResponse } from "node:http";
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
  const path =
    "sessions/" + createHash("sha256").update(token[1]).digest("hex") + ".json";
  const server = createServer(
    {
      async load() {
        const blob = await get(path, { access: "private", useCache: false });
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
  );
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } finally {
    await server.close();
  }
}
