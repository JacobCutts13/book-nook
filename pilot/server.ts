import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  registerAppTool,
  registerAppResource,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod";
import { initial, view, chapterInput, type Session } from "./state.js";
import {
  registerModuleTools,
  modulesUri,
  answerModule,
  moduleAnswer,
} from "./modules.js";
import { registerSourceTools, type SourceAccess } from "./sources.js";
import { registerNoteTools } from "./note-tools.js";
export type Store = {
  load: () => Promise<{ session: Session; etag?: string }>;
  save: (s: Session, etag?: string) => Promise<void>;
};
export function createServer(
  store: Store,
  html: string,
  access?: SourceAccess,
  noteToolNames?: {save:string; reply:string},
) {
  const server = new McpServer({ name: "Supervisor", version: "0.1.0" });
  const uri = "ui://supervisor/study.html";
  const meta = { ui: { resourceUri: uri } };
  if (noteToolNames && access && process.env.DATABASE_URL) registerNoteTools(server, store, access, noteToolNames);
  registerModuleTools(server, store, access, noteToolNames?.save);
  if (access) registerSourceTools(server, access, store);
  registerAppResource(server, "Modules", modulesUri, {}, async () => ({
    contents: [
      {
        uri: modulesUri,
        mimeType: RESOURCE_MIME_TYPE,
        text: html.replace("<main ", '<main data-modules="true" '),
      },
    ],
  }));
  const result = (session: Session) => {
    const snapshot = view(session);
    return {
      structuredContent: snapshot,
      content: [{ type: "text" as const, text: JSON.stringify(snapshot) }],
    };
  };
  registerAppTool(
    server,
    "resume_study",
    {
      title: "Resume study",
      annotations: { openWorldHint: false, title: "Resume study", readOnlyHint: true },
      description:
        "Displays the saved chapter quiz and its progress, or the sample quiz for a new session.",
      inputSchema: {},
      _meta: meta,
    },
    async () => result((await store.load()).session),
  );
  registerAppTool(
    server,
    "save_chapter",
    {
      title: "Save a chapter",
      annotations: { openWorldHint: false, title: "Save a chapter", idempotentHint: true, readOnlyHint: false, destructiveHint: true },
      description:
        "Saves a chapter quiz from pasted source text and supplied question pairs. Returns the quiz with its current progress. An existing quiz cannot be replaced.",
      inputSchema: chapterInput,
      _meta: meta,
    },
    async ({ title, source, pairs }) => {
      if (
        pairs.some(
          (p) =>
            [p.first, p.retry].some((q) => !source.includes(q.quote)) ||
            p.first.stem === p.retry.stem ||
            p.first.skill !== p.retry.skill,
        )
      )
        throw Error(
          "Use exact source quotes and distinct scenarios testing the same skill.",
        );
      const { etag, session } = await store.load();
      if (etag) {
        if (
          session.title === title &&
          JSON.stringify(session.deck) === JSON.stringify(pairs)
        )
          return result(session);
        throw Error("A session already exists. Resume it.");
      }
      const next = { ...initial(), title, deck: pairs };
      await store.save(next);
      return result(next);
    },
  );
  const legacyAnswer = z
    .object({
      sessionId: z.string().length(64),
      step: z.number().int().nonnegative(),
      choice: z.number().int().nonnegative(),
    })
    .strict();
  registerAppTool(
    server,
    "answer_question",
    {
      title: "Save an answer",
      annotations: { openWorldHint: false, title: "Save an answer", idempotentHint: true, readOnlyHint: false, destructiveHint: true },
      description:
        "Records a choice for a multipleChoice module or the current chapter quiz step and returns the updated progress.",
      inputSchema: {
        ...legacyAnswer.partial().shape,
        ...moduleAnswer.partial().shape,
      },
      _meta: { ui: { visibility: ["app"] } },
    },
    async (input) => {
      if (input.moduleId !== undefined)
        return answerModule(store, access, moduleAnswer.parse(input));
      const { sessionId, step, choice } = legacyAnswer.parse(input);
      const { session, etag } = await store.load();
      const current = view(session);
      if (sessionId !== current.sessionId)
        throw Error("The chapter changed. Resume before answering.");
      if (step < current.step && session.answers[step] === choice)
        return result(session);
      if (
        current.complete ||
        step !== current.step ||
        choice >= current.options.length
      )
        throw Error("Answer no longer applies. Resume to see saved progress.");
      const next = { ...session, answers: [...session.answers, choice] };
      await store.save(next, etag);
      return result(next);
    },
  );
  registerAppResource(server, "Study room", uri, {}, async () => ({
    contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: html }],
  }));
  return server;
}
