import { BlobPreconditionFailedError } from "@vercel/blob";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { registerAppTool } from "@modelcontextprotocol/ext-apps/server";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Store } from "./server.js";
import type { SourceAccess } from "./sources.js";
import type { Session } from "./state.js";

import { loadNotes } from "./notes.js";

const text = (max: number) => z.string().trim().min(1).max(max);
const ref = z.object({
  knowledgeSourceId: z
    .string()
    .uuid()
    .describe("The ID returned when this learner uploaded the source."),
  anchor: z
    .object({
      type: z.literal("pdf"),
      page: z
        .number()
        .int()
        .positive()
        .describe("Physical PDF page, starting at 1."),
    })
    .optional(),
  snippet: text(2000)
    .describe("Optional exact quote from this source at the anchor.")
    .optional(),
});
const refs = z.array(ref).min(1).max(8);
const indices = z.array(z.number().int().nonnegative()).min(1).max(6)
  .refine(values => new Set(values).size === values.length, "Select each choice only once.")
  .transform(values => [...values].sort((a, b) => a - b));
const sameChoices = (a: number[], b: number[]) => a.length === b.length && a.every((value, index) => value === b[index]);
const draft = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("summary"),
    content: z.object({ text: text(6000) }),
    knowledgeSourceRefs: refs,
  }),
  z.object({
    type: z.literal("multipleChoice"),
    content: z
      .object({
        prompt: text(1500),
        choices: z.array(text(500)).min(2).max(6),
        correctIndices: indices.describe("Nonempty unique zero-based indexes into choices."),
        rationale: text(2000),
      })
      .refine((c) => c.correctIndices.every(index => index < c.choices.length), {
        path: ["correctIndices"],
        message: "Choose an index within choices.",
      }),
    knowledgeSourceRefs: refs,
  }),
]);
type Module = z.infer<typeof draft> & { id: string };
type Attempt = {
  id: string;
  moduleId: string;
  choiceIndices: number[];
  attemptedAt: string;
};
export type ModuleBatch = {
  fingerprint: string;
  modules: Module[];
  continuedModuleIds?: string[];
};
export type ModuleLibrary = { batches: ModuleBatch[]; attempts: Attempt[] };
export const modulesUri = "ui://supervisor/modules.html";

function present(module: Module, attempts: Attempt[]) {
  const knowledgeSourceRefs = module.knowledgeSourceRefs;
  if (module.type === "summary") {
    return {
      id: module.id,
      type: module.type,
      content: module.content,
      knowledgeSourceRefs,
      attempts: [],
    };
  }
  const { prompt, choices, correctIndices, rationale } = module.content;
  return {
    id: module.id,
    type: module.type,
    content: { prompt, choices },
    knowledgeSourceRefs,
    attempts: attempts
      .filter((a) => a.moduleId === module.id)
      .map((a) => ({
        ...a,
        correct: sameChoices(a.choiceIndices, correctIndices),
        correctIndices,
        rationale,
      })),
  };
}
export type PresentedModule = ReturnType<typeof present>;
// Older batches had no reveal position: retain access through their last saved answer.
function continuedModules(batch: ModuleBatch, attempts: Attempt[]): string[] {
  if (batch.continuedModuleIds) return batch.continuedModuleIds;
  const lastAnswered = batch.modules.findLastIndex((m) =>
    attempts.some((a) => a.moduleId === m.id),
  );
  return batch.modules.slice(0, Math.max(0, lastAnswered)).map((m) => m.id);
}
async function result(
  modules: Module[],
  session: Session,
  access?: SourceAccess,
  includeHistory = false,
) {
  const library = session.modules;
  const attempts = library?.attempts ?? [];
  const notesStarted = performance.now();
  const notes =
    access?.userId && process.env.DATABASE_URL
      ? await loadNotes(
          access.userId,
          modules.map((m) => m.id),
        )
      : undefined;
  const notesMs = performance.now() - notesStarted;
  const snapshot = {
    ...(notes && { notes }),
    modules: modules.map((m) => present(m, attempts)),
    continuedModuleIds:
      library?.batches.flatMap((b) => continuedModules(b, attempts)) ?? [],
    ...(includeHistory && { recentAttempts: recentAttempts(library) }),
  };
  // Cache only within this authenticated response; never share sources across users.
  const citationsStarted = performance.now();
  const pages = new Map<string, ReturnType<SourceAccess["readPages"]>>();
  const evidencePreviews = Object.fromEntries(await Promise.all(modules.map(async m => [
    m.id, await Promise.all(m.knowledgeSourceRefs.map(async ref => {
      if (!access) return null;
      try {
        const page = ref.anchor?.page ?? 1;
        const key = ref.knowledgeSourceId + ":" + page;
        let reading = pages.get(key);
        if (!reading) {
          reading = access.readPages(ref.knowledgeSourceId, page);
          pages.set(key, reading);
        }
        const source = await reading;
        const text = source.pages.find(p => p.page === page)?.text;
        if (text === undefined) return null;
        // A stored snippet may locate an excerpt, but only source text is displayed.
        const start = ref.snippet ? Math.max(0, text.indexOf(ref.snippet)) : 0;
        return { title: source.title, page, excerpt: text.slice(start, start + 1200) };
      } catch { return null; }
    })),
  ])));
  const evidenceUrls = Object.fromEntries(modules.map(m => [
    m.id, m.knowledgeSourceRefs.map((ref, index) => evidencePreviews[m.id]?.[index]
      ? access?.evidenceUrl(ref.knowledgeSourceId, ref.anchor?.page) : null),
  ]));
  return {
    _meta: {
      timings: { notesMs, citationsMs: performance.now() - citationsStarted },
      grading: Object.fromEntries(modules.filter(m => m.type === "multipleChoice").map(m => [m.id, m.type === "multipleChoice" ? { correctIndices: m.content.correctIndices, rationale: m.content.rationale } : undefined])),
      evidencePreviews,
      evidenceUrls,
      ...(access?.noteWidgetKey && { noteWidgetKey: access.noteWidgetKey }),
    },
    structuredContent: snapshot,
    content: [{ type: "text" as const, text: JSON.stringify(snapshot) }],
  };
}

function recentAttempts(library?: ModuleLibrary) {
  if (!library) return [];
  const modules = new Map(
    library.batches.flatMap((b) => b.modules.map((m) => [m.id, m] as const)),
  );
  return library.attempts
    .slice(-12)
    .reverse()
    .flatMap((attempt) => {
      const module = modules.get(attempt.moduleId);
      if (module?.type !== "multipleChoice") return [];
      const { prompt, choices, correctIndices, rationale } = module.content;
      return [
        {
          ...attempt,
          prompt,
          choices,
          correctIndices,
          rationale,
          correct: sameChoices(attempt.choiceIndices, correctIndices),
          knowledgeSourceRefs: module.knowledgeSourceRefs,
        },
      ];
    });
}

export function registerModuleTools(
  server: McpServer,
  store: Store,
  access?: SourceAccess,
) {
  const meta = { ui: { resourceUri: modulesUri } };
  registerAppTool(
    server,
    "create_modules",
    {
      title: "Create modules",
      annotations: {
        openWorldHint: false,
        title: "Create modules",
        idempotentHint: true,
        readOnlyHint: false,
        destructiveHint: true,
      },
      description:
        "Saves and displays 1–12 summary or multipleChoice modules in the supplied order. Each module includes at least one source reference.",
      inputSchema: { modules: z.array(draft).min(1).max(12) },
      _meta: meta,
    },
    async ({ modules }) => {
      const fingerprint = createHash("sha256")
        .update(JSON.stringify(modules))
        .digest("hex");
      const { session, etag } = await store.load();
      const library = session.modules ?? { batches: [], attempts: [] };
      const existing = library.batches.find(
        (b) => b.fingerprint === fingerprint,
      );
      if (existing) return result(existing.modules, session, access);
      if (!access) throw Error("Knowledge source storage is unavailable.");
      const refs = modules.flatMap((module, i) =>
        module.knowledgeSourceRefs.map((ref, j) => ({
          ref,
          path: `modules[${i}].knowledgeSourceRefs[${j}]`,
        })),
      );
      try {
        await access.validateRefs(refs.map((item) => item.ref));
      } catch (error) {
        if (
          error instanceof Error &&
          "refIndex" in error &&
          typeof error.refIndex === "number" &&
          refs[error.refIndex]
        ) {
          throw Error(`${refs[error.refIndex].path}: ${error.message}`);
        }
        throw error;
      }
      const batch = {
        fingerprint,
        modules: modules.map((m) => ({ ...m, id: randomUUID() })),
        continuedModuleIds: [],
      };
      const next = {
        ...session,
        modules: { ...library, batches: [...library.batches, batch] },
      };
      await store.save(next, etag);
      return result(batch.modules, next, access);
    },
  );
  registerAppTool(
    server,
    "resume_study",
    {
      description:
        "Resume the latest saved study modules and their responses. An empty library is shown honestly when no modules have been saved.",
      inputSchema: {},
      annotations: {
        openWorldHint: false,
        title: "Resume study",
        readOnlyHint: true,
      },
      _meta: meta,
    },
    async () => {
      const { session } = await store.load();
      return result(
        session.modules?.batches.at(-1)?.modules ?? [],
        session,
        access,
        true,
      );
    },
  );
  registerAppTool(
    server,
    "show_module",
    {
      title: "Show a module",
      annotations: {
        openWorldHint: false,
        title: "Show a module",
        readOnlyHint: false,
        idempotentHint: true,
        destructiveHint: false,
      },
      description:
        "Displays a saved module by ID, including saved responses, highlights and note messages. Without a module ID, displays the latest group in order.",
      inputSchema: {
        moduleId: z.string().uuid().optional(),
        continue: z.boolean().optional(),
        progressOnly: z.boolean().optional(),
        widgetKey: z
          .string()
          .regex(/^[0-9a-f]{64}$/)
          .optional(),
      },
      _meta: meta,
    },
    async ({ moduleId, continue: advance, widgetKey, progressOnly }) => {
      if (advance) {
        if (
          !moduleId ||
          !access?.noteWidgetKey ||
          widgetKey !== access.noteWidgetKey
        )
          throw Error("Open the module to continue.");
        for (let retries = 0; ; retries++) {
          const { session, etag } = await store.load();
          const library = session.modules;
          const batch: ModuleBatch | undefined = library?.batches.find(
            (b): boolean => b.modules.some((m) => m.id === moduleId),
          );
          const index =
            batch?.modules.findIndex((m) => m.id === moduleId) ?? -1;
          if (!library || !batch || index < 0)
            throw Error("Module unavailable.");
          const continued: string[] = continuedModules(batch, library.attempts);
          if (continued.includes(moduleId))
            return progressOnly ? { content: [], structuredContent: { continuedModuleIds: continued } } : result(batch.modules, session, access);
          if (
            batch.modules.slice(0, index).some((m) => !continued.includes(m.id))
          )
            throw Error("Continue the previous module first.");
          if (
            batch.modules[index].type === "multipleChoice" &&
            !library.attempts.some((a) => a.moduleId === moduleId)
          )
            throw Error("Submit an answer first.");
          const nextBatch = {
            ...batch,
            continuedModuleIds: [...continued, moduleId],
          };
          const next = {
            ...session,
            modules: {
              ...library,
              batches: library.batches.map((b) =>
                b === batch ? nextBatch : b,
              ),
            },
          };
          try {
            await store.save(next, etag);
            const response = progressOnly
              ? { content: [], structuredContent: { continuedModuleIds: nextBatch.continuedModuleIds }, _meta: {} }
              : await result(nextBatch.modules, next, access);
            return {
              ...response,
              _meta: {
                ...response._meta,
                requestContinuation: index === batch.modules.length - 1,
              },
            };
          } catch (error) {
            if (!(error instanceof BlobPreconditionFailedError) || retries >= 3)
              throw error;
          }
        }
      }
      const { session } = await store.load();
      const batches = session.modules?.batches ?? [];
      const modules = moduleId
        ? batches.flatMap((b) => b.modules).filter((m) => m.id === moduleId)
        : (batches.at(-1)?.modules ?? []);
      if (moduleId && !modules.length) throw Error("Module unavailable.");
      return result(modules, session, access, !moduleId);
    },
  );
}
export const moduleAnswer = z
  .object({
    moduleId: z.string().uuid(),
    attemptId: z.string().uuid(),
    choiceIndices: indices,
    previousAttemptId: z.string().uuid().optional(),
    continue: z.boolean().optional(),
    widgetKey: z.string().optional(),
  })
  .strict();
export async function answerModule(
  store: Store,
  access: SourceAccess | undefined,
  {
    moduleId,
    attemptId,
    choiceIndices,
    previousAttemptId,
    continue: advance,
    widgetKey,
  }: z.infer<typeof moduleAnswer>,
) {
  if (advance && (!access?.noteWidgetKey || widgetKey !== access.noteWidgetKey)) throw Error("Widget unavailable.");
  const timings = { correlationId: attemptId, loadMs: 0, saveMs: 0 };
  const replyFor = async (module: Module, session: Session) => {
    const response = advance
      ? { content: [{ type: "text" as const, text: "Answer saved." }], structuredContent: { modules: [present(module, session.modules?.attempts ?? [])] }, _meta: { timings: { notesMs: 0, citationsMs: 0 } } }
      : await result([module], session, access);
    return { ...response, _meta: { ...response._meta, timings: { ...response._meta.timings, ...timings } } };
  };
  for (let retries = 0; ; retries++) {
    const loadStarted = performance.now();
    const { session, etag } = await store.load();
    timings.loadMs += performance.now() - loadStarted;
    const library = session.modules;
    const batch = library?.batches.find((b) =>
      b.modules.some((m) => m.id === moduleId),
    );
    const module = batch?.modules.find((m) => m.id === moduleId);
    if (!library || !batch || module?.type !== "multipleChoice")
      throw Error("Question unavailable.");
    const existing = library.attempts.find((a) => a.id === attemptId);
    if (existing) {
      if (
        existing.moduleId !== moduleId ||
        !sameChoices(existing.choiceIndices, choiceIndices)
      )
        throw Error("Attempt ID already used with a different answer.");
      return replyFor(module, session);
    }
    const previous = library.attempts
      .filter((a) => a.moduleId === moduleId)
      .at(-1);
    if (previous?.id !== previousAttemptId)
      throw Error("The answer has changed. Reload saved progress.");
    if (choiceIndices.some(index => index >= module.content.choices.length))
      throw Error("Select one of the displayed choices.");
    const attempt = {
      id: attemptId,
      moduleId,
      choiceIndices,
      attemptedAt: new Date().toISOString(),
    };
    const next = {
      ...session,
      modules: { ...library, attempts: [...library.attempts, attempt],
        batches: advance ? library.batches.map(b => b === batch ? { ...b, continuedModuleIds: [...new Set([...continuedModules(b, library.attempts), moduleId])] } : b) : library.batches,
      },
    };
    try {
      const saveStarted = performance.now();
      try { await store.save(next, etag); } finally { timings.saveMs += performance.now() - saveStarted; }
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError && retries < 3) continue;
      throw error;
    }
    const reply = await replyFor(module, next);
    const completed =
      !previous &&
      batch.modules.every(
        (m) =>
          m.id === moduleId ||
          m.type === "summary" ||
          library.attempts.some((a) => a.moduleId === m.id),
      );
    return completed
      ? {
          ...reply,
          _meta: {
            ...reply._meta,
            completedBatch: batch.modules.map((m) => m.id),
          },
        }
      : reply;
  }
}
