import { createElement as h } from "react";
import { Document, Page, renderToBuffer, Text } from "@react-pdf/renderer";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { docxXmlSize, extractDocument, MAX_DOCX_XML_BYTES, MAX_TEXT_CHARS, tidy } from "./extract";

const file = (name: string, bytes: Uint8Array) => ({ name, size: bytes.length, bytes });
const utf8 = (s: string) => new TextEncoder().encode(s);

async function pdf(pages: string[]): Promise<Uint8Array> {
  const doc = h(Document, null, ...pages.map((t, i) => h(Page, { key: i, size: "A4" }, h(Text, null, t))));
  return new Uint8Array(await renderToBuffer(doc as never));
}

async function docx(paragraphs: string[]): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file("_rels/.rels", '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  const body = paragraphs.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join("");
  zip.file("word/document.xml", `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`);
  return zip.generateAsync({ type: "uint8array" });
}

describe("extractDocument (R4, E10)", () => {
  it("reads a PDF", async () => {
    const r = await extractDocument(file("brief.pdf", await pdf(["Budget agreed at 12,500 GBP", "Start in March"])));
    expect(r.ok && r.kind).toBe("pdf");
    expect(r.ok && r.pages).toBe(2);
    expect(r.ok && r.text).toContain("12,500 GBP");
  });

  it("reads a Word document", async () => {
    const r = await extractDocument(file("notes.docx", await docx(["Priya wants three senior hires.", "Timeline: 8 weeks."])));
    expect(r.ok && r.text).toBe("Priya wants three senior hires.\n\nTimeline: 8 weeks.");
  });

  it("reads plain text and markdown", async () => {
    const r = await extractDocument(file("call.md", utf8("# Call\n\n\n\nNeeds   two hires  ")));
    expect(r.ok && r.text).toBe("# Call\n\nNeeds two hires");
  });

  it("refuses an empty file", async () => {
    expect(await extractDocument(file("a.txt", new Uint8Array()))).toMatchObject({ ok: false, code: "empty" });
  });

  it("refuses a file over 4 MB without reading it", async () => {
    expect(await extractDocument({ name: "big.pdf", size: 5 * 1024 * 1024, bytes: utf8("%PDF-") })).toMatchObject({ ok: false, code: "too_large" });
  });

  it("checks the file's content, not just its name", async () => {
    expect(await extractDocument(file("fake.pdf", utf8("MZ this is a program")))).toMatchObject({ ok: false, code: "wrong_type" });
    expect(await extractDocument(file("photo.png", utf8("not allowed")))).toMatchObject({ ok: false, code: "wrong_type" });
    expect(await extractDocument(file("bin.txt", new Uint8Array([72, 0, 105])))).toMatchObject({ ok: false, code: "wrong_type" });
  });

  it("refuses a PDF with too many pages", async () => {
    expect(await extractDocument(file("long.pdf", await pdf(Array.from({ length: 16 }, (_, i) => `Page ${i}`))))).toMatchObject({ ok: false, code: "too_many_pages" });
  });

  it("refuses a damaged PDF with a clear message", async () => {
    expect(await extractDocument(file("broken.pdf", utf8("%PDF-1.7 garbage")))).toMatchObject({ ok: false, code: "unreadable" });
  });

  it("keeps at most 20,000 characters and says so", async () => {
    const r = await extractDocument(file("long.txt", utf8("word ".repeat(6000))));
    expect(r.ok && r.truncated).toBe(true);
    expect(r.ok && r.text.length).toBe(MAX_TEXT_CHARS);
  });

  it("tidy keeps paragraphs and drops extra spacing", () => {
    expect(tidy("a  b\r\n\r\n\r\nc \n")).toBe("a b\n\nc");
  });
});

describe("zip-bomb guard and time limit (Phase 4a, row 10)", () => {
  it("measures a normal .docx's XML from its zip directory, without unpacking", async () => {
    const size = docxXmlSize(await docx(["Short notes."]));
    expect(size).toBeGreaterThan(100);
    expect(size).toBeLessThan(MAX_DOCX_XML_BYTES);
  });

  it("refuses a .docx whose XML would unpack past the limit, before reading it", async () => {
    const zip = new JSZip();
    zip.file("word/document.xml", "<w:t>" + "a".repeat(MAX_DOCX_XML_BYTES + 1024) + "</w:t>");
    const bomb = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    expect(bomb.length).toBeLessThan(200_000); // tiny on disk
    const r = await extractDocument(file("bomb.docx", bomb));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toMatch(/unpacks to far more than a normal document/);
  });

  it("refuses a .docx whose zip directory cannot be read", async () => {
    const broken = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(docxXmlSize(broken)).toBeNull();
    expect((await extractDocument(file("broken.docx", broken))).ok).toBe(false);
  });
});
