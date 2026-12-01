import type { App } from "@modelcontextprotocol/ext-apps";
import type { PresentedModule } from "./modules";

import { moduleMessaging } from "./module-messaging";

export function mountModules(app: App, root: HTMLElement) {
  const messaging = moduleMessaging(app);
  const notices = new Map<string, string>();
  const requestedPractice = new Set<string>();
  let modules: PresentedModule[] = [];
  let receivedResult = false;
  const evidenceUrls = new Map<string, (string | null)[]>();
  function rememberLinks(meta?: Record<string, unknown>) {
    const urls = meta?.evidenceUrls;
    if (!urls || typeof urls !== "object") return;
    for (const [id, links] of Object.entries(urls)) {
      if (Array.isArray(links)) evidenceUrls.set(id, links);
    }
  }
  const pending = new Set<string>();
  const failures = new Map<string, string>();
  const retrying = new Set<string>();
  function apply(snapshot: Record<string, unknown> | undefined) {
    if (!Array.isArray(snapshot?.modules)) return false;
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
    retrying.delete(moduleId);
    render(moduleId);
  }
  function render(focusModuleId?: string) {
    root.replaceChildren();
    if (!modules.length)
      root.textContent = "Ask Claude to create a module from your material.";
    for (const module of modules) {
      const card = document.createElement("section");
      const heading = document.createElement("h2");
      heading.textContent =
        module.type === "summary" ? "Summary" : module.content.prompt;
      root.append(card);
      card.append(heading);
      if (module.id === focusModuleId) {
        heading.tabIndex = -1;
        heading.focus();
      }
      const status = document.createElement("p");
      status.setAttribute("role", "status");
      if (module.type === "summary") {
        const text = document.createElement("p");
        text.textContent = module.content.text;
        card.append(text);
        if (messaging.supported()) {
          const practise = button("Practise this", card, async () => {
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
          practise.disabled = requestedPractice.has(module.id);
        } else {
          card.append("Ask for practice in chat.");
        }
      } else {
        const previous = module.attempts.at(-1);
        if (previous && !retrying.has(module.id)) {
          status.textContent =
            (previous.correct
              ? "Correct. "
              : "Answer: " +
                module.content.choices[previous.correctIndex] +
                ". ") + previous.rationale;
          card.append(status);
          button("Try again", card, () => {
            retrying.add(module.id);
            render(module.id);
          });
        } else {
          const choices = document.createElement("div");
          if (!previous) card.append(messaging.supported()
            ? "Answering the last unanswered question will ask Claude to continue."
            : "After the last question, say “continue” in chat.");
          card.append(choices, status);
          const attemptId = crypto.randomUUID();
          module.content.choices.forEach((label, choiceIndex) => {
            button(label, choices, async () => {
              pending.add(module.id);
              choices
                .querySelectorAll("button")
                .forEach((b) => (b.disabled = true));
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
            }).disabled = pending.has(module.id) || failures.has(module.id);
          });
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
        const message = document.createElement("p");
        message.setAttribute("role", "status");
        message.textContent = notice;
        card.append(message);
      }
      for (const [index, ref] of module.knowledgeSourceRefs.entries()) {
        const url = evidenceUrls.get(module.id)?.[index];
        if (!url) continue;
        button(
          ref.anchor ? "Open page " + ref.anchor.page : "Open source",
          card,
          async () => {
            try {
              const opened = await app.openLink({ url });
              if (opened.isError) throw Error();
            } catch {
              status.textContent =
                "Could not open the source. Reopen the module to refresh its link.";
              card.append(status);
            }
          },
        );
      }
    }
  }
  app.ontoolresult = (r) => {
    rememberLinks(r._meta);
    if (apply(r.structuredContent)) receivedResult = true;
  };
  app
    .connect()
    .then(reload)
    .catch(() => {
      if (receivedResult) return;
      root.textContent = "Could not load saved progress.";
      button("Reload saved progress", root, () => {
        void reload().catch(() => {});
      });
    });
}
