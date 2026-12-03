import { citations, type SourcePreview } from "./citation-widget";
import type { App } from "@modelcontextprotocol/ext-apps";
import type { PresentedModule } from "./modules";

import { noteWidget } from "./note-widget";
import type { Note, Passage } from "./notes";
import { moduleMessaging } from "./module-messaging";

export function mountModules(app: App, root: HTMLElement, connect: () => Promise<void>) {
  const messaging = moduleMessaging(app);
  const notices = new Map<string, string>();
  const requestedPractice = new Set<string>();
  let modules: PresentedModule[] = [];
  let notes: Note[] = [];
  let widgetKey: string | undefined;
  const bindNote = noteWidget(async change => {
    if (!widgetKey) throw Error("Notes unavailable.");
    const response = await app.callServerTool({name: "save_note", arguments: {...change, widgetKey}});
    if (response.isError) throw Error("Could not save. Reopen the note and try again.");
    const updated = response.structuredContent?.note as Note | undefined;
    if (!updated) throw Error("Could not confirm the saved note.");
    notes = [...notes.filter(n => n.id !== updated.id), updated];
    return updated;
  }, () => render());
  function passage(el: HTMLElement, moduleId: string, field: Passage["field"]) {
    if (widgetKey) bindNote(el, moduleId, field, notes);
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
    if (Array.isArray(snapshot.notes)) notes = snapshot.notes as Note[];
    modules = (snapshot.modules as PresentedModule[]).map(incoming => {
      const current = modules.find(m => m.id === incoming.id);
      return current && current.attempts.length > incoming.attempts.length ? current : incoming;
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
    el.textContent = label;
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
      PresentedModule | undefined;
    if (updated?.id !== moduleId) throw Error();
    rememberLinks(response._meta);
    modules = modules.map((m) => (m.id === moduleId && updated.attempts.length >= m.attempts.length ? updated : m));
    selections.delete(moduleId);
    retrying.delete(moduleId);
    render(moduleId);
  }
  function render(focusModuleId?: string) {
    root.replaceChildren();
    if (!modules.length)
      root.textContent = "No study modules have been saved yet. Ask for a Supervisor browser upload link, upload your PDF there, then return to chat. A chat attachment alone does not confirm an upload. Earlier chapter records remain saved but are not displayed as modules.";
    let practice: HTMLElement | undefined;
    let questionIndex = 0;
    const questions = modules.filter(module => module.type === "multipleChoice");
    for (const module of modules) {
      const card = document.createElement("section");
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
          const answered = questions.filter(question => question.attempts.length > 0).length;
          progress.textContent = answered + " of " + questions.length + " answered";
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
        const paragraph = document.createElement("p");
        const text = document.createElement("span");
        text.textContent = module.content.text;
        paragraph.append(text);
        card.append(paragraph);
        citationPassage = text;
        passage(text, module.id, "text");
        const footer = document.createElement("footer");
        card.append(footer);
        if (messaging.supported()) {
          footer.append("Ask Claude for two questions about this summary.");
          const practise = button("Practise this", footer, async () => {
            if (requestedPractice.has(module.id)) return;
            requestedPractice.add(module.id);
            practise.disabled = true;
            const sent = await messaging.sendMessage(
              "Create two multiple-choice modules about summary " + module.id +
              ", one comprehension question and one application question. Use its source references: " +
              JSON.stringify(module.knowledgeSourceRefs),
            );
            if (!sent) {
              requestedPractice.delete(module.id);
              notices.set(module.id, "Could not send. Try again or ask for practice in chat.");
            } else {
              notices.set(module.id, "Practice request sent to chat.");
            }
            render(module.id);
          });
          practise.className = "primary";
          practise.disabled = requestedPractice.has(module.id);
        } else {
          footer.append("Ask for practice in chat.");
        }
      } else {
        const previous = module.attempts.at(-1);
        const graded = previous && !retrying.has(module.id) ? previous : undefined;
        const choices = document.createElement("fieldset");
        heading.id = "question-" + module.id;
        choices.setAttribute("aria-labelledby", heading.id);
        choices.disabled = Boolean(graded) || pending.has(module.id) || failures.has(module.id);
        card.append(choices);
        module.content.choices.forEach((text, index) => {
          const row = document.createElement("label");
          const radio = document.createElement("input");
          radio.type = "radio";
          radio.name = module.id;
          radio.checked = index === (graded?.choiceIndex ?? selections.get(module.id));
          radio.onchange = () => {
            selections.set(module.id, index);
            status.textContent = "";
          };
          const label = document.createElement("span");
          label.textContent = text;
          row.append(radio, label);
          if (graded && (index === graded.correctIndex || index === graded.choiceIndex)) {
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
          status.textContent = (graded.correct ? "Correct. " : "Answer: " +
            module.content.choices[graded.correctIndex] + ". ");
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
              const batch = response._meta?.completedBatch;
              if (Array.isArray(batch)) {
                notices.set(module.id, "Asking Claude to continue from your answers…");
                render(module.id);
                const sent = await messaging.sendMessage(
                  "Read the saved attempts and source references for these modules: " +
                  batch.join(", ") +
                  ". Based on my answers, explain what I missed, create fresh modules, or suggest a stopping point.",
                );
                notices.set(module.id, sent
                  ? "Continuation request sent to chat."
                  : "Your answer is saved. Say “continue” in chat.");
                render(module.id);
              }
            } catch {
              pending.delete(module.id);
              failures.set(module.id, "Could not confirm the saved answer.");
              render(module.id);
            }
          });
          choices.onkeydown = event => {
            if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
              event.preventDefault();
              if (!event.repeat) check.click();
            }
          };
          check.className = "primary";
          check.disabled = choices.disabled;
          if (!previous && questionIndex === questions.length) {
            const hint = document.createElement("footer");
            hint.textContent = messaging.supported()
              ? "Answering the last unanswered question will ask Claude to continue."
              : "After the last question, say “continue” in chat.";
            card.append(hint);
          }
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
              failures.delete(module.id);
              applyAnswer(response, module.id);
            } catch {
              failures.set(module.id, "Still unable to load progress.");
              render(module.id);
            }
          });
        }
      }
      const notice = notices.get(module.id);
      if (notice) {
        const message = document.createElement("footer");
        message.setAttribute("role", "status");
        if (module.type === "multipleChoice" && questions.every(question => question.attempts.length)) {
          const correct = questions.filter(question => question.attempts.at(-1)?.correct).length;
          const score = document.createElement("strong");
          score.textContent = "Set complete, " + correct + " of " + questions.length + " correct.";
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
