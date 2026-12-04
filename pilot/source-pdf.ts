import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);

export const maxPdfBytes = 3 * 1024 * 1024;

export function normalizeQuote(text: string) {
  return text.normalize("NFC").replace(/\s+/gu, " ").trim();
}

/** Match normalized citations while retaining offsets into the original source. */
export function quoteOffset(text: string, quote: string): number {
  let normalized = "";
  const offsets: number[] = [];
  for (const { segment, index } of new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)) {
    for (const char of segment.normalize("NFC")) {
      if (/\s/u.test(char)) {
        if (!normalized || normalized.endsWith(" ")) continue;
        normalized += " ";
        offsets.push(index);
      } else {
        normalized += char;
        for (let unit = 0; unit < char.length; unit++) offsets.push(index);
      }
    }
  }
  const match = normalized.indexOf(normalizeQuote(quote));
  return match < 0 ? -1 : offsets[match] ?? -1;
}

/** Extract only in memory; keep the uploaded bytes as the authoritative source. */
export async function extractPages(bytes: Uint8Array): Promise<string[]> {
  const { getDocument, GlobalWorkerOptions } =
    await import("pdfjs-dist/legacy/build/pdf.mjs");
  // Resolve the worker explicitly so serverless dependency tracing includes it.
  GlobalWorkerOptions.workerSrc = pathToFileURL(
    require.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs"),
  ).href;
  const task = getDocument({
    data: Uint8Array.from(bytes),
    useWorkerFetch: false,
    useSystemFonts: false,
    useWasm: false,
    verbosity: 0,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > 100)
      throw Error("Choose a chapter of 100 pages or fewer.");
    const pages: string[] = [];
    for (let page = 1; page <= doc.numPages; page++) {
      const pdfPage = await doc.getPage(page);
      const content = await pdfPage.getTextContent();
      const text = normalizeQuote(
        content.items.map((item) => ("str" in item ? item.str : "")).join(" "),
      );
      if (text.length > 32000)
        throw Error(
          "This page has too much text. Split the PDF into smaller pages.",
        );
      pages.push(text);
      pdfPage.cleanup();
    }
    if (!pages.some(Boolean))
      throw Error("This PDF has no readable text. Choose a text-based PDF.");
    return pages;
  } finally {
    await task.destroy();
  }
}
