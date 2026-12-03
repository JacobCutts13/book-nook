import type { App } from "@modelcontextprotocol/ext-apps";
import { moduleMessaging } from "./module-messaging";

export function mountUpload(app: App, root: HTMLElement, connect: () => Promise<void>) {
  const messaging = moduleMessaging(app);
  let uploadUrl = "";
  let sourceId = "";
  let busy = false;
  let ready = false;
  let notified = false;
  const card = document.createElement("section");
  const heading = document.createElement("h2");
  heading.textContent = "Upload a knowledge source";
  const help = document.createElement("p");
  help.textContent = "Choose or drop a text-based PDF, up to 3 MiB and 100 pages. Password-protected PDFs are not supported.";
  const input = document.createElement("input");
  input.type = "file";
  input.accept = ".pdf,application/pdf";
  input.hidden = true;
  const choose = document.createElement("button");
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("width", "16");
  icon.setAttribute("height", "16");
  icon.setAttribute("aria-hidden", "true");
  icon.innerHTML = '<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>';
  choose.append(icon, " Choose PDF");
  choose.disabled = true;
  choose.onclick = () => input.click();
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  status.textContent = "Checking upload…";
  root.replaceChildren(card);
  card.append(heading, help, input, choose, status);
  const fallback = () => `Your source is saved. Continue in chat with source ID ${sourceId}. You do not need to upload again.`;
  async function saved(data: Record<string, unknown>, notify: boolean) {
    if (data.knowledgeSourceId !== sourceId || typeof data.title !== "string" || typeof data.pageCount !== "number")
      throw Error("Could not confirm the saved source. Retry with the same PDF.");
    ready = true;
    choose.hidden = true;
    help.textContent = `${data.title} · ${data.pageCount} pages · Source ${sourceId}`;
    status.textContent = fallback();
    if (!notify || notified) return;
    notified = true;
    status.textContent = "Source saved. Requesting continuation in chat…";
    const sent = await messaging.sendMessage(`The PDF ${JSON.stringify(data.title)} is saved as knowledge source ${sourceId} (${data.pageCount} pages). Read this source with read_knowledge_source and use its passages and physical page references to generate grounded study modules.`);
    status.textContent = sent
      ? "Source saved. Request sent to chat. If it appears in the composer, press Send. A tutor reply has not been confirmed. If needed, continue in chat with source ID " + sourceId + "."
      : "Could not confirm delivery to chat. " + fallback();
  }
  async function upload(file?: File) {
    if (!file || busy || ready || !uploadUrl) return;
    if (!file.size || file.size > 3 * 1024 * 1024 || !file.name.toLowerCase().endsWith(".pdf")) {
      status.textContent = "Choose a non-empty PDF up to 3 MiB.";
      input.value = "";
      return;
    }
    busy = true;
    choose.disabled = true;
    status.textContent = "Uploading and checking PDF…";
    try {
      const response = await fetch(uploadUrl, { method: "POST", body: file, credentials: "omit", headers: { "content-type": "application/octet-stream", "x-file-name": encodeURIComponent(file.name) } });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "Could not confirm upload. Retry with the same PDF.");
      await saved(data, true);
    } catch (error) {
      status.textContent = (error instanceof Error ? error.message + " " : "") + "Upload not confirmed. Choose the same PDF to retry, or choose another PDF if validation failed.";
    } finally {
      busy = false;
      choose.disabled = false;
      input.value = "";
    }
  }
  input.onchange = () => void upload(input.files?.[0]);
  card.ondragover = event => event.preventDefault();
  card.ondrop = event => { event.preventDefault(); void upload(event.dataTransfer?.files[0]); };
  app.ontoolresult = async result => {
    if (uploadUrl) return;
    const data = result.structuredContent;
    if (typeof data?.uploadUrl !== "string" || typeof data.knowledgeSourceId !== "string") return;
    uploadUrl = data.uploadUrl;
    sourceId = data.knowledgeSourceId;
    try {
      const url = new URL(uploadUrl);
      url.searchParams.set("status", "1");
      const response = await fetch(url, { credentials: "omit" });
      const current = await response.json();
      if (!response.ok) throw Error(current.error || "Could not check this upload. Reopen it in chat.");
      if (current.pending === true) { status.textContent = "Choose a PDF to begin."; choose.disabled = false; }
      else await saved(current, false);
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : "Reopen this upload in chat.";
    }
  };
  void connect().catch(() => { status.textContent = "Could not connect to chat. Use the browser upload link from the tool result."; });
}
