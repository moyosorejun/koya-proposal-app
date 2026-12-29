import { describe, expect, it } from "vitest";
import { SECTION_KEYS } from "@/lib/proposal/sections";
import { pdfFilename, renderProposalPdf } from "./proposal-pdf";

describe("proposal PDF (R7)", () => {
  it("renders a real PDF from the stored sections", async () => {
    const sections = Object.fromEntries(
      SECTION_KEYS.map((k) => [k, `Paragraph for ${k} with **bold**.\n\n- one\n- two\n\nPrice [Needs input: pricing].`]),
    ) as Record<(typeof SECTION_KEYS)[number], string>;
    const pdf = await renderProposalPdf({
      clientName: "Ada Obi",
      companyName: "Brightpath",
      salespersonName: "Sam Sales",
      callDate: "28 December 2026",
      approvedOn: "29 December 2026",
      sections,
    });
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(2000);
  }, 30_000);

  it("makes a safe filename", () => {
    expect(pdfFilename('Bright/path "Logistics"')).toBe("Proposal - Brightpath Logistics.pdf");
    expect(pdfFilename("***")).toBe("Proposal - Koya Talent.pdf");
  });
});
