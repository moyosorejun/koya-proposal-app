// Text from an uploaded document (R4, A13, D46, E10). Server only. The file itself is never
// stored: only its text and its name (D46), so there is no Storage bucket to secure.
//
// Checks, each with its own message (R9):
//  - size: 1 byte to 4 MB (Vercel refuses requests over about 4.5 MB, so the form never gets there)
//  - type: by the file's first bytes, not only its name (a renamed .exe is not a PDF)
//  - PDF: at most MAX_PAGES pages; a scan with no text layer is refused, not sent to Claude empty
//  - text: at most 20,000 characters are kept (the supporting-material limit)
import "server-only";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_PAGES = 15;
export const MAX_TEXT_CHARS = 20_000;
export const ACCEPTED = ".pdf,.docx,.txt,.md";

export type Extracted = { ok: true; filename: string; text: string; truncated: boolean; pages: number | null; kind: "pdf" | "docx" | "text" };
export type ExtractError = { ok: false; code: "empty" | "too_large" | "wrong_type" | "too_many_pages" | "no_text" | "unreadable"; message: string };

type Kind = "pdf" | "docx" | "text";

function detect(bytes: Uint8Array, name: string): Kind | null {
  const ext = name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  const startsWith = (sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (ext === "pdf") return startsWith([0x25, 0x50, 0x44, 0x46, 0x2d]) ? "pdf" : null; // %PDF-
  if (ext === "docx") return startsWith([0x50, 0x4b, 0x03, 0x04]) ? "docx" : null; // a zip, as every .docx is
  if (ext === "txt" || ext === "md") {
    // Plain text: valid UTF-8 and no NUL bytes (which would mean a binary file with a text name).
    if (bytes.includes(0)) return null;
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      return "text";
    } catch {
      return null;
    }
  }
  return null;
}

/** Tidies extracted text: one blank line at most between paragraphs, no trailing spaces. */
export function tidy(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const fail = (code: ExtractError["code"], message: string): ExtractError => ({ ok: false, code, message });

export async function extractDocument(file: { name: string; size: number; bytes: Uint8Array }): Promise<Extracted | ExtractError> {
  const name = file.name.replace(/[^\w .()-]/g, "_").slice(0, 120) || "document";
  if (file.size === 0 || file.bytes.length === 0) return fail("empty", `${name} is empty. Choose another file.`);
  if (file.size > MAX_UPLOAD_BYTES) return fail("too_large", `${name} is over 4 MB. Upload a shorter document, or paste the relevant part into the notes box.`);
  const kind = detect(file.bytes, name);
  if (!kind) return fail("wrong_type", `${name} is not a PDF, Word (.docx), .txt or .md file. Save it as one of those, or paste the text into the notes box.`);

  let raw = "";
  let pages: number | null = null;
  try {
    if (kind === "pdf") {
      const { getDocumentProxy, extractText } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(file.bytes));
      pages = pdf.numPages;
      if (pages > MAX_PAGES) return fail("too_many_pages", `${name} has ${pages} pages; the limit is ${MAX_PAGES}. Upload the pages that matter, or paste them into the notes box.`);
      const { text } = await extractText(pdf, { mergePages: true });
      raw = text;
    } else if (kind === "docx") {
      const mammoth = await import("mammoth");
      const { value } = await mammoth.extractRawText({ buffer: Buffer.from(file.bytes) });
      raw = value;
    } else {
      raw = new TextDecoder("utf-8").decode(file.bytes);
    }
  } catch {
    return fail("unreadable", `${name} could not be read. It may be damaged or password-protected. Try saving it again, or paste the text into the notes box.`);
  }

  const text = tidy(raw);
  if (!text) {
    return fail(
      "no_text",
      kind === "pdf"
        ? `${name} has no text to read (it may be a scanned image). Paste the text into the notes box instead.`
        : `${name} has no text in it. Choose another file.`,
    );
  }
  const truncated = text.length > MAX_TEXT_CHARS;
  return { ok: true, filename: name, text: truncated ? text.slice(0, MAX_TEXT_CHARS) : text, truncated, pages, kind };
}
