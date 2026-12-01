import postgres from "postgres";
import type { ModuleLibrary } from "./modules.js";

let connection: ReturnType<typeof postgres> | undefined;
function database() {
  if (!process.env.DATABASE_URL)
    throw Error("Configure DATABASE_URL for knowledge search.");
  return (connection ??= postgres(process.env.DATABASE_URL, {
    max: 2,
    idle_timeout: 10,
  }));
}

export async function searchKnowledge(
  owner: string,
  query: string,
  ids: string[],
  read: (id: string) => Promise<{ title: string; pages: string[] }>,
  library: ModuleLibrary | undefined,
  evidenceUrl: (id: string, page: number) => string,
) {
  const sql = database();
  const indexed = await sql<{ source_id: string }[]>`
    select source_id from document_chunk where learner_id = ${owner} and position = 0`;
  const ready = new Set(indexed.map((row) => row.source_id));
  const unavailableSourceIds: string[] = [];
  for (const id of ids) {
    if (ready.has(id)) continue;
    try {
      const { title, pages } = await read(id);
      const chunks = pages
        .flatMap((text, i) =>
          (text.match(/.{1,800}(?:\s|$)|.{1,800}/gu) ?? []).map((part) => ({
            learner_id: owner,
            source_id: id,
            page: i + 1,
            title,
            text: part.trim(),
          })),
        )
        .map((chunk, position) => ({ ...chunk, position }));
      await sql.begin(async (tx) => {
        for (let i = 0; i < chunks.length; i += 500)
          await tx`insert into document_chunk ${tx(chunks.slice(i, i + 500))} on conflict do nothing`;
      });
    } catch {
      unavailableSourceIds.push(id);
    }
  }

  const hits = await sql<
    {
      source_id: string;
      page: number;
      title: string;
      text: string;
      body: boolean;
    }[]
  >`
    with hits as (
      select *, to_tsvector('english', text) @@ q as body,
        ts_rank(to_tsvector('english', text), q) as rank
      from document_chunk, plainto_tsquery('english', ${query}) q
      where learner_id = ${owner} and (to_tsvector('english', text) @@ q
        or (position = 0 and to_tsvector('english', title) @@ q))
    ), numbered as (
      select *, row_number() over (partition by source_id order by rank desc, position) as n
      from hits
    ) select * from numbered where n <= 3 order by rank desc, source_id, position limit 30`;
  const sources = new Map<
    string,
    {
      knowledgeSourceId: string;
      title: string;
      passages: {
        anchor: { type: "pdf"; page: number };
        snippet: string;
        url: string;
      }[];
    }
  >();
  for (const hit of hits) {
    const source = sources.get(hit.source_id) ?? {
      knowledgeSourceId: hit.source_id,
      title: hit.title,
      passages: [],
    };
    source.passages.push({
      anchor: { type: "pdf", page: hit.page },
      snippet: hit.text,
      url: evidenceUrl(hit.source_id, hit.page),
    });
    sources.set(hit.source_id, source);
  }
  const candidates = (library?.batches ?? []).flatMap((batch) => batch.modules);
  const attempted = new Set(
    library?.attempts.map((attempt) => attempt.moduleId),
  );
  const contents = candidates.map((m) => ({
    id: m.id,
    text:
      m.type === "summary"
        ? m.content.text
        : [
            m.content.prompt,
            ...m.content.choices,
            attempted.has(m.id) ? m.content.rationale : "",
          ].join(" "),
  }));
  const direct = await sql<{ id: string }[]>`
    select id from jsonb_to_recordset(${JSON.stringify(contents)}::text::jsonb) as m(id text, text text)
    where to_tsvector('english', text) @@ plainto_tsquery('english', ${query})`;
  const matches = new Set(direct.map((m) => m.id));
  const modules = candidates
    .filter(
      (m) =>
        matches.has(m.id) ||
        m.knowledgeSourceRefs.some((ref) =>
          hits.some(
            (hit) =>
              hit.body &&
              hit.source_id === ref.knowledgeSourceId &&
              (ref.anchor || ref.snippet) &&
              (!ref.anchor || ref.anchor.page === hit.page) &&
              (!ref.snippet || hit.text.includes(ref.snippet)),
          ),
        ),
    )
    .map(({ id, type, knowledgeSourceRefs }) => ({
      id,
      type,
      knowledgeSourceRefs,
    }));
  return { sources: [...sources.values()], modules, unavailableSourceIds };
}
