import { markdown } from "./markdown";
import { citations, type SourcePreview } from "./citation-widget";
import type { App } from "@modelcontextprotocol/ext-apps";
import type { PresentedModule } from "./modules";

import { noteWidget } from "./note-widget";
import type { Note, Passage } from "./notes";
import { moduleMessaging } from "./module-messaging";

export function mountModules(
  app: App,
  root: HTMLElement,
  connect: () => Promise<void>,
) {
  const messaging = moduleMessaging(app);
  const notices = new Map<string, string>();
  let modules: PresentedModule[] = [];
  let notes: Note[] = [];
  let continued = new Set<string>();
  const continuing = new Set<string>();
  let widgetKey: string | undefined;
  const bindNote = noteWidget(
    async (change) => {
      if (!widgetKey) throw Error("Notes unavailable.");
      const response = await app.callServerTool({
        name: "save_note",
        arguments: { ...change, widgetKey },
      });
      if (response.isError)
        throw Error("Could not save. Reopen the note and try again.");
      const updated = response.structuredContent?.note as Note | undefined;
      if (!updated) throw Error("Could not confirm the saved note.");
      notes = [...notes.filter((n) => n.id !== updated.id), updated];
      return updated;
    },
    () => render(),
  );
  function passage(el: HTMLElement, moduleId: string, field: Passage["field"]) {
    const source = el.textContent ?? "";
    const positions = markdown(el, source, field !== "text");
    if (widgetKey) bindNote(el, moduleId, field, notes, source, positions);
  }
  let receivedResult = false;
  const evidencePreviews = new Map<string, (SourcePreview | null)[]>();
  const evidenceUrls = new Map<string, (string | null)[]>();
  function rememberLinks(meta?: Record<string, unknown>) {
    if (typeof meta?.noteWidgetKey === "string") widgetKey = meta.noteWidgetKey;
    const previews = meta?.evidencePreviews;
    if (previews && typeof previews === "object") {
      for (const [id, values] of Object.entries(previews)) {
        if (Array.isArray(values)) evidencePreviews.set(id, values);
      }
    }
    const urls = meta?.evidenceUrls;
    if (!urls || typeof urls !== "object") return;
    for (const [id, links] of Object.entries(urls)) {
      if (Array.isArray(links)) evidenceUrls.set(id, links);
    }
  }
  const selections = new Map<string, number>();
  const pending = new Set<string>();
  const failures = new Map<string, string>();
  const retrying = new Set<string>();
  function apply(snapshot: Record<string, unknown> | undefined) {
    if (!Array.isArray(snapshot?.modules)) return false;
    if (Array.isArray(snapshot.continuedModuleIds))
      continued = new Set([
        ...continued,
        ...(snapshot.continuedModuleIds as string[]),
      ]);
    if (Array.isArray(snapshot.notes)) notes = snapshot.notes as Note[];
    modules = (snapshot.modules as PresentedModule[]).map((incoming) => {
      const current = modules.find((m) => m.id === incoming.id);
      return current && current.attempts.length > incoming.attempts.length
        ? current
        : incoming;
    });
    render();
    return true;
  }
  async function reload() {
    const result = await app.callServerTool({
      name: "show_module",
      arguments: {},
    });
    if (!receivedResult) rememberLinks(result._meta);
    if (!receivedResult && !result.isError && apply(result.structuredContent))
      return;
    if (!receivedResult) throw Error("Could not load modules.");
  }
  function button(label: string, parent: HTMLElement, onClick: () => void) {
    const el = document.createElement("button");
    const icon = document.createElement("span");
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = label.startsWith("Check")
      ? "✓ "
      : label.startsWith("Try") || label.startsWith("Reload")
        ? "↻ "
        : label.startsWith("Open")
          ? "↗ "
          : "";
    el.append(icon, label);
    el.onclick = onClick;
    parent.append(el);
    return el;
  }
  function applyAnswer(
    response: Awaited<ReturnType<App["callServerTool"]>>,
    moduleId: string,
  ) {
    if (response.isError || !Array.isArray(response.structuredContent?.modules))
      throw Error();
    const updated = response.structuredContent.modules[0] as
      | PresentedModule
      | undefined;
    if (updated?.id !== moduleId) throw Error();
    rememberLinks(response._meta);
    modules = modules.map((m) =>
      m.id === moduleId && updated.attempts.length >= m.attempts.length
        ? updated
        : m,
    );
    failures.delete(moduleId);
    selections.delete(moduleId);
    retrying.delete(moduleId);
    render(moduleId);
  }
  function render(focusModuleId?: string) {
    root.replaceChildren();
    if (!modules.length)
      root.textContent =
        "No study modules have been saved yet. Ask for a Supervisor browser upload link, upload your PDF there, then return to chat. A chat attachment alone does not confirm an upload. Earlier chapter records remain saved but are not displayed as modules.";
    let practice: HTMLElement | undefined;
    let questionIndex = 0;
    const questions = modules.filter(
      (module) => module.type === "multipleChoice",
    );
    const currentIndex = modules.findIndex((m) => !continued.has(m.id));
    const visible =
      currentIndex < 0 ? modules : modules.slice(0, currentIndex + 1);
    for (const module of visible) {
      const card = document.createElement("section");
      card.dataset.moduleId = module.id;
      card.tabIndex = -1;
      const heading = document.createElement("h2");
      const prompt = document.createElement("span");
      prompt.textContent = module.type === "summary" ? "Summary" : module.content.prompt;
      heading.append(prompt);
      heading.setAttribute("aria-label", prompt.textContent);
      let citationPassage: HTMLElement = prompt;
      if (module.type === "summary" || !practice) {
        const panel = document.createElement("article");
        const header = document.createElement("header");
        const mark = document.createElement("b");
        mark.textContent = "S";
        mark.setAttribute("aria-hidden", "true");
        header.append(mark, module.type === "summary" ? heading : "Practice");
        panel.append(header, card);
        root.append(panel);
        practice = module.type === "summary" ? undefined : panel;
        if (practice) {
          const progress = document.createElement("small");
          const answered = questions.filter(
            (question) => question.attempts.length > 0,
          ).length;
          progress.textContent =
            answered + " of " + questions.length + " answered";
          header.append(progress);
        }
      } else {
        practice.append(card);
      }
      if (module.type === "multipleChoice") {
        const position = document.createElement("small");
        position.textContent = ++questionIndex + " of " + questions.length;
        card.append(position, heading);
        passage(prompt, module.id, "prompt");
      }
      if (module.id === focusModuleId) {
        heading.tabIndex = -1;
        heading.focus();
      }
      const status = document.createElement("p");
      status.setAttribute("role", "status");
      if (module.type === "summary") {
        const paragraph = document.createElement("div");
        const text = document.createElement("div");
        text.textContent = module.content.text;
        paragraph.append(text);
        card.append(paragraph);
        citationPassage = text;
        passage(text, module.id, "text");
      } else {
        const previous = module.attempts.at(-1);
        const graded =
          previous && !retrying.has(module.id) ? previous : undefined;
        const choices = document.createElement("fieldset");
        heading.id = "question-" + module.id;
        choices.setAttribute("aria-labelledby", heading.id);
        choices.disabled =
          Boolean(graded) || pending.has(module.id) || failures.has(module.id);
        card.append(choices);
        module.content.choices.forEach((text, index) => {
          const row = document.createElement("label");
          const radio = document.createElement("input");
          radio.type = "radio";
          radio.name = module.id;
          radio.checked =
            index === (graded?.choiceIndex ?? selections.get(module.id));
          radio.onchange = () => {
            selections.set(module.id, index);
            status.textContent = "";
          };
          const label = document.createElement("span");
          label.textContent = text;
          row.append(radio, label);
          if (
            graded &&
            (index === graded.correctIndex || index === graded.choiceIndex)
          ) {
            const correct = index === graded.correctIndex;
            row.className = correct ? "correct" : "incorrect";
            const mark = document.createElement("small");
            mark.textContent = correct ? "Correct answer" : "Your answer";
            row.append(mark);
          }
          choices.append(row);
          passage(label, module.id, ("choice" + index) as Passage["field"]);
        });
        card.append(status);
        if (graded) {
          status.className = graded.correct ? "correct" : "incorrect";
          status.textContent = graded.correct
            ? "Correct. "
            : "Answer: " + module.content.choices[graded.correctIndex] + ". ";
          const rationale = document.createElement("span");
          rationale.textContent = graded.rationale;
          status.append(rationale);
          passage(rationale, module.id, "rationale");
          if (module.id === focusModuleId) {
            status.tabIndex = -1;
            status.focus();
          }
          button("Try again", card, () => {
            retrying.add(module.id);
            render(module.id);
          });
        } else {
          const check = button("Check answer", card, async () => {
            if (pending.has(module.id)) return;
            const choiceIndex = selections.get(module.id);
            if (choiceIndex === undefined) {
              status.textContent = "Choose an answer, then check it.";
              choices.querySelector("input")?.focus();
              return;
            }
            const attemptId = crypto.randomUUID();
            pending.add(module.id);
            choices.disabled = true;
            check.disabled = true;
            try {
              const response = await app.callServerTool({
                name: "answer_question",
                arguments: {
                  moduleId: module.id,
                  attemptId,
                  choiceIndex,
                  ...(previous && { previousAttemptId: previous.id }),
                },
              });
              pending.delete(module.id);
              applyAnswer(response, module.id);
            } catch {
              pending.delete(module.id);
              failures.set(module.id, "Could not confirm the saved answer.");
              render(module.id);
            }
          });
          choices.onkeydown = (event) => {
            if (
              event.key === "Enter" &&
              event.target instanceof HTMLInputElement
            ) {
              event.preventDefault();
              if (!event.repeat) check.click();
            }
          };
          check.className = "primary";
          check.disabled = choices.disabled;
        }
        const failure = failures.get(module.id);
        if (failure) {
          const message = document.createElement("p");
          message.setAttribute("role", "status");
          message.textContent = failure;
          card.append(message);
          button("Reload saved progress", card, async () => {
            try {
              const response = await app.callServerTool({
                name: "show_module",
                arguments: { moduleId: module.id },
              });
              applyAnswer(response, module.id);
            } catch {
              failures.set(module.id, "Still unable to load progress.");
              render(module.id);
            }
          });
        }
      }
      if (
        module.type === "summary" ||
        (module.attempts.length > 0 &&
          !retrying.has(module.id) &&
          !pending.has(module.id) &&
          !failures.has(module.id))
      ) {
        const next = modules[modules.indexOf(module) + 1];
        if (!continued.has(module.id)) {
          const advance = button("Continue →", card, async () => {
            if (continuing.has(module.id)) return;
            continuing.add(module.id);
            advance.disabled = true;
            try {
              const response = await app.callServerTool({
                name: "show_module",
                arguments: { moduleId: module.id, continue: true, widgetKey },
              });
              rememberLinks(response._meta);
              if (response.isError) throw Error();
              notices.delete(module.id);
              if (!apply(response.structuredContent)) throw Error();
              if (next) {
                const target = root.querySelector<HTMLElement>(
                  '[data-module-id="' + next.id + '"]',
                );
                target?.focus();
                target?.scrollIntoView({
                  behavior: matchMedia("(prefers-reduced-motion: reduce)")
                    .matches
                    ? "instant"
                    : "smooth",
                  block: "start",
                });
              } else if (response._meta?.requestContinuation) {
                notices.set(module.id, "Requesting the next modules…");
                render();
                const sent = await messaging.sendMessage(
                  "Read the saved attempts and source references for these modules: " +
                    modules.map((m) => m.id).join(", ") +
                    ". Based on my progress, create fresh modules or suggest a stopping point.",
                );
                notices.set(
                  module.id,
                  sent
                    ? "Request sent to chat. If it appears in the composer, press Send. A tutor reply has not been confirmed."
                    : "These modules are saved. Say “continue” in chat; the host could not confirm the request.",
                );
                render();
              }
            } catch {
              notices.set(
                module.id,
                "Could not confirm progress. Continue again to retry safely.",
              );
              continuing.delete(module.id);
              render();
            } finally {
              continuing.delete(module.id);
              advance.disabled = false;
            }
          });
          advance.className = "primary";
          advance.disabled = continuing.has(module.id);
        } else if (!next) {
          const footer = document.createElement("footer");
          footer.textContent =
            "These modules are complete. Continue in chat when you are ready.";
          card.append(footer);
        }
      }
      const notice = notices.get(module.id);
      if (notice) {
        const message = document.createElement("footer");
        message.setAttribute("role", "status");
        if (
          module.type === "multipleChoice" &&
          questions.every((question) => question.attempts.length)
        ) {
          const correct = questions.filter(
            (question) => question.attempts.at(-1)?.correct,
          ).length;
          const score = document.createElement("strong");
          score.textContent =
            "Set complete, " +
            correct +
            " of " +
            questions.length +
            " correct.";
          message.append(score);
        }
        const detail = document.createElement("span");
        detail.textContent = notice;
        message.append(detail);
        card.append(message);
      }
      citationPassage.after(citations(app, module.knowledgeSourceRefs, evidencePreviews.get(module.id), evidenceUrls.get(module.id)));
    }
  }
  app.ontoolresult = (r) => {
    rememberLinks(r._meta);
    if (apply(r.structuredContent)) receivedResult = true;
  };
  connect()
    .then(reload)
    .catch(() => {
      if (receivedResult) return;
      root.textContent = "Could not load saved progress.";
      button("Reload saved progress", root, () => {
        void reload().catch(() => {});
      });
    });
}
