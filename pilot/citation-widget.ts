import type { App } from "@modelcontextprotocol/ext-apps";
export type SourcePreview = { title: string; page?: number; excerpt: string };

// Sibling of the note-bound passage: controls never enter passage offsets.
export function citations(app: App, refs: readonly { anchor?: { page: number } }[], previews?: (SourcePreview | null)[], urls?: (string | null)[]) {
  const group = document.createElement("span");
  group.className = "citations";
  refs.forEach((ref, index) => {
    const trigger = document.createElement("button");
    trigger.className = "citation-marker";
    trigger.setAttribute("aria-label", `Source ${index + 1}`);
    trigger.dataset.number = String(index + 1);
    const panel = document.createElement("div");
    panel.className = "citation-preview";
    panel.popover = "auto";
    panel.setAttribute("aria-label", `Source ${index + 1}`);
    const title = document.createElement("strong");
    const preview = previews?.[index];
    title.textContent = preview?.title ?? "Source unavailable";
    const page = document.createElement("p");
    page.textContent = `Page ${preview?.page ?? ref.anchor?.page ?? 1}`;
    const excerpt = document.createElement("blockquote");
    excerpt.textContent = preview?.excerpt || "Exact excerpt unavailable.";
    const open = document.createElement("button");
    open.textContent = "↗ Open original";
    open.disabled = !urls?.[index];
    open.onclick = async () => {
      try {
        const result = await app.openLink({ url: urls![index]! });
        if (result.isError) throw Error();
      } catch { status.textContent = "Could not open source. Reopen the module to refresh its link."; }
    };
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    const close = document.createElement("button");
    close.textContent = "× Close";
    close.onclick = () => { trigger.focus(); panel.hidePopover(); };
    panel.append(title, page, excerpt, open, close, status);
    let pinned = false;
    const show = () => {
      panel.showPopover();
      trigger.setAttribute("aria-expanded", "true");
    };
    trigger.onclick = () => { pinned = true; show(); open.focus(); };
    trigger.onpointerenter = event => { if (event.pointerType === "mouse") show(); };
    trigger.onfocus = show;
    group.addEventListener("focusout", () => queueMicrotask(() => {
      if (!pinned && !group.contains(document.activeElement)) panel.hidePopover();
    }));
    group.onpointerleave = () => { if (!pinned && !group.contains(document.activeElement)) panel.hidePopover(); };
    panel.addEventListener("toggle", () => {
      if (!panel.matches(":popover-open")) { pinned = false; trigger.setAttribute("aria-expanded", "false"); }
    });
    panel.onkeydown = event => {
      if (event.key === "Escape") { event.preventDefault(); panel.hidePopover(); trigger.focus(); panel.hidePopover(); }
    };
    group.append(trigger, panel);
  });
  return group;
}
