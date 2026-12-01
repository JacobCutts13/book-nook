import { createHash } from "node:crypto";
import { get, put } from "@vercel/blob";
import { extractPages, maxPdfBytes } from "./source-pdf.js";

export type SourceFile = { title: string; pageCount: number; digest: string };
export type SourceStore = {
  getFile(
    owner: string,
    id: string,
  ): Promise<{ file: SourceFile; bytes: Uint8Array } | null>;
  saveFile(
    owner: string,
    id: string,
    title: string,
    bytes: Uint8Array,
  ): Promise<SourceFile>;
};

async function readManifest(path: string): Promise<SourceFile | null> {
  const blob = await get(path, { access: "private", useCache: false });
  if (!blob) return null;
  if (blob.statusCode !== 200) throw Error("Could not load the source.");
  return (await new Response(blob.stream).json()) as SourceFile;
}

export const sourceStore: SourceStore = {
  async getFile(owner, id) {
    const base = `sources/${owner}/${id}`;
    const file = await readManifest(base + ".json");
    if (!file) return null;
    const blob = await get(`${base}/${file.digest}.pdf`, {
      access: "private",
      useCache: false,
    });
    if (!blob || blob.statusCode !== 200)
      throw Error("Could not load the original PDF.");
    return {
      file,
      bytes: new Uint8Array(await new Response(blob.stream).arrayBuffer()),
    };
  },
  async saveFile(owner, id, title, bytes) {
    if (bytes.length > maxPdfBytes) throw Error("Choose a PDF under 3 MiB.");
    const base = `sources/${owner}/${id}`;
    const digest = createHash("sha256").update(bytes).digest("hex");
    const existing = await readManifest(base + ".json");
    if (existing) {
      if (existing.digest !== digest)
        throw Error("This upload already contains a different file.");
      return existing;
    }
    const pages = await extractPages(bytes);
    const file: SourceFile = { title, pageCount: pages.length, digest };
    // Publish the manifest last. A retry with identical bytes writes the same original.
    await put(`${base}/${digest}.pdf`, Buffer.from(bytes), {
      access: "private",
      contentType: "application/pdf",
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    try {
      await put(base + ".json", JSON.stringify(file), {
        access: "private",
        contentType: "application/json",
        addRandomSuffix: false,
        allowOverwrite: false,
      });
    } catch (error) {
      const winner = await readManifest(base + ".json");
      if (winner?.digest === digest) return winner;
      if (winner) throw Error("This upload already contains a different file.");
      throw error;
    }
    return file;
  },
};
