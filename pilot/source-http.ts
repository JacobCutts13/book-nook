import { accountDeleted } from "./account.js";
import type { IncomingMessage, ServerResponse } from "node:http";
import { stageFile } from "./transfer.js";
import { verifySourceGrant } from "./source-links.js";
import { maxPdfBytes } from "./source-pdf.js";
import { sourceStore } from "./source-store.js";
import { uploadPage } from "./source-upload.js";

async function readBytes(req: IncomingMessage & { body?: unknown }) {
  if (Number(req.headers["content-length"]) > maxPdfBytes)
    throw Error("Choose a PDF under 3 MiB.");
  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > maxPdfBytes) throw Error("Choose a PDF under 3 MiB.");
    return req.body;
  }
  if (req.body != null)
    throw Error("Send the original PDF bytes as application/octet-stream.");
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of req) {
    const buffer = Buffer.from(chunk);
    length += buffer.length;
    if (length > maxPdfBytes) throw Error("Choose a PDF under 3 MiB.");
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "content-type, x-file-name");
  if (req.method === "OPTIONS") { res.writeHead(204).end(); return; }
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const url = new URL(req.url ?? "/", "http://localhost");
  const grant = verifySourceGrant(
    url.searchParams.get("grant"),
    process.env.PILOT_KEY ?? "",
  );
  const json = (status: number, data: unknown) => {
    res
      .writeHead(status, { "Content-Type": "application/json" })
      .end(JSON.stringify(data));
  };
  if (!grant || await accountDeleted(grant.userId))
    return json(403, {
      error: "This link is invalid or expired. Ask Claude to reopen it.",
    });
  if (grant.action === "read") {
    if (req.method !== "GET")
      return json(405, { error: "Use GET to open the source." });
    const source = await sourceStore.getFile(grant.userId, grant.id);
    if (!source) return json(404, { error: "This source is unavailable." });
    res
      .writeHead(200, {
        "Content-Type": source.file.format === "text" ? "text/plain; charset=utf-8" : "application/pdf",
        "Content-Disposition":
          "inline; filename*=UTF-8''" + encodeURIComponent(source.file.title),
        "Content-Length": source.bytes.length,
      })
      .end(source.bytes);
    return;
  }
  if (grant.action === "stage") {
    if (req.method !== "PUT") return json(405, { error: "Use PUT to upload." });
    try {
      const bytes = await readBytes(req);
      if (!(await stageFile(grant, bytes)))
        return json(400, { error: "The PDF differs from the declared file." });
      res.writeHead(204).end();
    } catch {
      return json(400, { error: "The upload could not be stored." });
    }
    return;
  }
  if (req.method === "GET" && url.searchParams.get("status") === "1") {
    try {
      const saved = await sourceStore.getFile(grant.userId, grant.id);
      return json(200, saved ? { knowledgeSourceId: grant.id, title: saved.file.title, pageCount: saved.file.pageCount } : { pending: true });
    } catch { return json(503, { error: "Could not check the saved source. Reopen this upload in chat." }); }
  }
  if (req.method === "GET") {
    res
      .writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy":
          "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      })
      .end(uploadPage);
    return;
  }
  if (req.method !== "POST") return json(405, { error: "Use POST to upload." });
  const type = req.headers["content-type"]?.split(";")[0];
  if (type !== "application/octet-stream" && type !== "application/pdf") {
    return json(415, { error: "Send the original PDF bytes." });
  }
  try {
    const name = req.headers["x-file-name"];
    const title =
      typeof name === "string"
        ? decodeURIComponent(name).split(/[\\/]/).pop()?.trim()
        : undefined;
    const bytes = await readBytes(req);
    if (!bytes.subarray(0, 1024).includes("%PDF-"))
      return json(400, { error: "Choose a valid PDF file." });
    const file = await sourceStore.saveFile(
      grant.userId,
      grant.id,
      title?.slice(0, 160) || "Chapter.pdf",
      bytes,
    );
    return json(200, {
      knowledgeSourceId: grant.id,
      title: file.title,
      pageCount: file.pageCount,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("different file"))
      return json(409, { error: message });
    if (/^Choose |^This (PDF|page) |^Send the original/.test(message))
      return json(400, { error: message });
    if (
      error instanceof Error &&
      ["PasswordException", "InvalidPDFException"].includes(error.name)
    ) {
      return json(400, { error: "Choose a valid PDF without a password." });
    }
    // Log the failure category without recording tokens, filenames or document text.
    const category = message.includes("worker")
      ? "PDF worker"
      : message.includes("DOMMatrix")
        ? "PDF runtime"
        : error instanceof Error
          ? error.name
          : "unknown";
    console.error("PDF upload failed:", category);
    return json(503, { error: "Could not save the PDF. Try uploading again." });
  }
}
