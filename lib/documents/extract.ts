// Text from an uploaded document (R4, A13, D46, E10). Server only. The file itself is never
// stored: only its text and its name (D46), so there is no Storage bucket to secure.
//
// Checks, each with its own message (R9):
//  - size: 1 byte to 4 MB (Vercel refuses requests over about 4.5 MB, so the form never gets there)
//  - type: by the file's first bytes, not only its name (a renamed .exe is not a PDF)
//  - PDF: at most MAX_PAGES pages; a scan with no text layer is refused, not sent to Claude empty
//  - text: at most 20,000 characters are kept (the supporting-material limit)
//  - Phase 4a: reading stops after 20 seconds, and a .docx that would unzip to an oversized document
//    (a "zip bomb") is refused from its zip directory, before anything is unpacked
import "server-only";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_PAGES = 15;
export const MAX_TEXT_CHARS = 20_000;
export const ACCEPTED = ".pdf,.docx,.txt,.md";
export const EXTRACT_TIMEOUT_MS = 20_000;
/** A real .docx under 4 MB unzips its XML to a few MB at most. */
export const MAX_DOCX_XML_BYTES = 10 * 1024 * 1024;
const MAX_DOCX_ENTRIES = 2000;

/**
 * Reads a zip's central directory (no unpacking) and returns the total unzipped size of its XML parts,
 * or null if the directory cannot be read or uses sizes too large to state (zip64).
 */
export function docxXmlSize(bytes: Uint8Array): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // End of central directory: signature 0x06054b50, within the last 64 KB + 22 bytes.
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const entries = view.getUint16(eocd + 10, true);
  let at = view.getUint32(eocd + 16, true);
  if (entries > MAX_DOCX_ENTRIES || at >= bytes.length) return null;
  let total = 0;
  for (let n = 0; n < entries; n++) {
    if (at + 46 > bytes.length || view.getUint32(at, true) !== 0x02014b50) return null;
    const size = view.getUint32(at + 24, true);
    const nameLength = view.getUint16(at + 28, true);
    const extraLength = view.getUint16(at + 30, true);
    const commentLength = view.getUint16(at + 32, true);
    if (size === 0xffffffff) return null;
    const entryName = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    if (/\.(xml|rels)$/i.test(entryName)) total += size;
    at += 46 + nameLength + extraLength + commentLength;
  }
  return total;
}

class ExtractTimeout extends Error {}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    work,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new ExtractTimeout()), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

export type Extracted = { ok: true; filename: string; text: string; truncated: boolean; pages: number | null; kind: "pdf" | "docx" | "text" };
export type ExtractError = { ok: false; code: "empty" | "too_large" | "wrong_type" | "too_many_pages" | "no_text" | "unreadable" | "timeout"; message: string };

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

  if (kind === "docx") {
    const xml = docxXmlSize(file.bytes);
    if (xml === null || xml > MAX_DOCX_XML_BYTES) {
      return fail("unreadable", `${name} could not be read safely: it unpacks to far more than a normal document. Save it again from Word, or paste the text into the notes box.`);
    }
  }

  let raw = "";
  let pages: number | null = null;
  try {
    ({ raw, pages } = await withTimeout(read(kind, file.bytes), EXTRACT_TIMEOUT_MS));
  } catch (err) {
    if (err instanceof TooManyPages) return fail("too_many_pages", `${name} has ${err.pages} pages; the limit is ${MAX_PAGES}. Upload the pages that matter, or paste them into the notes box.`);
    if (err instanceof ExtractTimeout) return fail("timeout", `${name} took too long to read (over ${EXTRACT_TIMEOUT_MS / 1000} seconds). Upload a shorter document, or paste the text into the notes box.`);
    return fail("unreadable", `${name} could not be read. It may be damaged or password-protected. Try saving it again, or paste the text into the notes box.`);
  }
  return finish(name, kind, raw, pages);
}

class TooManyPages extends Error {
  constructor(readonly pages: number) {
    super("too many pages");
  }
}

async function read(kind: Kind, bytes: Uint8Array): Promise<{ raw: string; pages: number | null }> {
  let raw = "";
  let pages: number | null = null;
  {
    if (kind === "pdf") {
      const { getDocumentProxy, extractText } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(bytes));
      pages = pdf.numPages;
      if (pages > MAX_PAGES) throw new TooManyPages(pages);
      const { text } = await extractText(pdf, { mergePages: true });
      raw = text;
    } else if (kind === "docx") {
      const mammoth = await import("mammoth");
      const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
      raw = value;
    } else {
      raw = new TextDecoder("utf-8").decode(bytes);
    }
  }
  return { raw, pages };
}

function finish(name: string, kind: Kind, raw: string, pages: number | null): Extracted | ExtractError {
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
