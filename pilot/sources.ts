import { randomUUID } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { extractPages, normalizeQuote } from "./source-pdf.js";
import { sourceLink } from "./source-links.js";
import { sourceStore, type SourceStore } from "./source-store.js";

import { searchKnowledge } from "./search.js";
import type { ModuleLibrary } from "./modules.js";
import type { Store } from "./server.js";

type Ref = {
  knowledgeSourceId: string;
  anchor?: { type: "pdf"; page: number };
  snippet?: string;
};

export function createSourceAccess(
  owner: string,
  key: string,
  origin: string,
  store: SourceStore = sourceStore,
) {
  async function read(id: string) {
    if (!z.uuid().safeParse(id).success)
      throw Error("Invalid knowledgeSourceId.");
    const source = await store.getFile(owner, id);
    if (!source)
      throw Error(
        "Source unavailable. Complete the upload or choose a source you own.",
      );
    return {
      title: source.file.title,
      pages: await extractPages(source.bytes),
    };
  }
  return {
    async search(query: string, library?: ModuleLibrary) {
      return searchKnowledge(
        owner,
        query,
        await store.listIds(owner).catch(() => undefined),
        read,
        library,
        (id, page) =>
          sourceLink(origin, key, owner, id, "read") + "#page=" + page,
      );
    },
    beginUpload() {
      const knowledgeSourceId = randomUUID();
      return {
        knowledgeSourceId,
        uploadUrl: sourceLink(origin, key, owner, knowledgeSourceId, "upload"),
      };
    },
    async readPages(id: string, startPage = 1) {
      const source = await read(id);
      if (
        !Number.isInteger(startPage) ||
        startPage < 1 ||
        startPage > source.pages.length
      ) {
        throw Error("Choose a page in the original PDF.");
      }
      const pages: { page: number; text: string }[] = [];
      let characters = 0;
      let page = startPage;
      for (; page <= source.pages.length && pages.length < 5; page++) {
        const text = source.pages[page - 1];
        if (pages.length && characters + text.length > 32000) break;
        pages.push({ page, text });
        characters += text.length;
      }
      return {
        title: source.title,
        pageCount: source.pages.length,
        pages,
        ...(page <= source.pages.length ? { nextPage: page } : {}),
      };
    },
    evidenceUrl(id: string, page = 1) {
      return sourceLink(origin, key, owner, id, "read") + "#page=" + page;
    },
    async validateRefs(refs: readonly Ref[]) {
      const sources = new Map<string, Awaited<ReturnType<typeof read>>>();
      for (const [refIndex, ref] of refs.entries()) {
        try {
          let source = sources.get(ref.knowledgeSourceId);
          if (!source) {
            source = await read(ref.knowledgeSourceId);
            sources.set(ref.knowledgeSourceId, source);
          }
          const page = ref.anchor?.page;
          if (
            page !== undefined &&
            (!Number.isInteger(page) || page < 1 || page > source.pages.length)
          ) {
            throw Error(
              `Page ${page} is outside the source's ${source.pages.length} pages.`,
            );
          }
          if (ref.snippet !== undefined) {
            const snippet = normalizeQuote(ref.snippet);
            const candidates =
              page === undefined ? source.pages : [source.pages[page - 1]];
            if (
              !snippet ||
              !candidates.some((text) => text.includes(snippet))
            ) {
              throw Error(
                "The quoted snippet does not occur at the source reference.",
              );
            }
          }
        } catch (error) {
          throw Object.assign(
            error instanceof Error
              ? error
              : Error("Could not validate the reference."),
            { refIndex },
          );
        }
      }
    },
  };
}

export type SourceAccess = ReturnType<typeof createSourceAccess>;

export function registerSourceTools(
  server: McpServer,
  access: SourceAccess,
  store: Store,
) {
  function result(data: Record<string, unknown>) {
    return {
      content: [{ type: "text" as const, text: JSON.stringify(data) }],
      structuredContent: data,
    };
  }
  if (process.env.DATABASE_URL) {
    server.registerTool(
      "search_knowledge",
      {
        title: "Search knowledge",
        annotations: { openWorldHint: false, title: "Search knowledge", readOnlyHint: true },
        description:
          "Search saved PDF titles, passages and active modules by topic keywords. Open a passage URL at its cited page or call show_module with its ID.",
        inputSchema: { query: z.string().trim().min(1).max(300) },
      },
      async ({ query }) =>
        result(await access.search(query, (await store.load()).session.modules)),
    );
  }
  server.registerTool(
    "upload_knowledge_source",
    {
      title: "Upload a knowledge source",
      annotations: { openWorldHint: false, title: "Upload a knowledge source", readOnlyHint: false, destructiveHint: true },
      description:
        "Start a private PDF upload for this learner. Give the learner the upload link unless the host can transfer the original attachment directly. Once uploaded, call read_knowledge_source with the returned ID.",
      inputSchema: {},
    },
    async () => result(access.beginUpload()),
  );
  server.registerTool(
    "read_knowledge_source",
    {
      title: "Read a knowledge source",
      annotations: { openWorldHint: false, title: "Read a knowledge source", readOnlyHint: true },
      description:
        "Read text and physical page numbers from a saved PDF chapter. Use nextPage to continue. Cite these page numbers when creating modules.",
      inputSchema: {
        knowledgeSourceId: z.uuid(),
        startPage: z.number().int().positive().optional(),
      },
    },
    async ({ knowledgeSourceId, startPage }) =>
      result(await access.readPages(knowledgeSourceId, startPage)),
  );
}
