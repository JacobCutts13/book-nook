import { App, applyDocumentTheme, applyHostFonts, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";
import { mountModules } from "./module-widget";
const app = new App({ name: "Supervisor", version: "0.1.0" });
const root = document.querySelector("main")!;
function applyHostContext() {
  const context = app.getHostContext();
  if (context?.theme) applyDocumentTheme(context.theme);
  if (context?.styles?.variables) applyHostStyleVariables(context.styles.variables);
  if (context?.styles?.css?.fonts) applyHostFonts(context.styles.css.fonts);
}
app.onhostcontextchanged = applyHostContext;
const connected = () => app.connect().then(applyHostContext);
root.dataset.modules = "true";
mountModules(app, root, connected);
