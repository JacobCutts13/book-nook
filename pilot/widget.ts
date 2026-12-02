import { App, applyDocumentTheme, applyHostFonts, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";
import { mountModules } from "./module-widget";
import type { view } from "./state";
const app = new App({ name: "Supervisor", version: "0.1.0" });
const root = document.querySelector("main")!;
function render(s: ReturnType<typeof view>) {
  root.replaceChildren();
  function add(tag: string, text: string) {
    const el = document.createElement(tag);
    el.textContent = text;
    root.append(el);
    return el;
  }
  add("small", s.title);
  if (s.feedback) add("p", s.feedback);
  add("h2", s.complete ? "Session complete" : s.stem);
  if (s.complete)
    add("p", s.score + " / " + s.total + " correct on the first try.");
  s.options.forEach((label, choice) => {
    const btn = add("button", label);
    btn.onclick = async () => {
      root.querySelectorAll("button").forEach((b) => (b.disabled = true));
      try {
        const r = await app.callServerTool({
          name: "answer_question",
          arguments: { sessionId: s.sessionId, step: s.step, choice },
        });
        if (r.isError) throw Error();
        render(r.structuredContent as ReturnType<typeof view>);
      } catch {
        recover();
      }
    };
  });
}
function recover() {
  root.textContent = "Could not confirm the saved answer. ";
  const b = document.createElement("button");
  b.textContent = "Reload saved progress";
  root.append(b);
  b.onclick = refresh;
}
async function refresh() {
  try {
    const r = await app.callServerTool({ name: "resume_study", arguments: {} });
    if (r.isError) throw Error();
    render(r.structuredContent as ReturnType<typeof view>);
  } catch {
    recover();
  }
}
function applyHostContext() {
  const context = app.getHostContext();
  if (context?.theme) applyDocumentTheme(context.theme);
  if (context?.styles?.variables) applyHostStyleVariables(context.styles.variables);
  if (context?.styles?.css?.fonts) applyHostFonts(context.styles.css.fonts);
}
app.onhostcontextchanged = applyHostContext;
const connected = () => app.connect().then(applyHostContext);
if (root.dataset.modules) mountModules(app, root, connected);
else {
  app.ontoolresult = () => {};
  connected().then(refresh).catch(recover);
}
