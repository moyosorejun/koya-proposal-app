// The proposal PDF (R7): the template's 6 numbered sections (08 "Document structure"),
// with the cover facts written by code from the intake (D9), never by the model.
// Built on demand from the stored sections (D32). Server only.
import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { parseMarkdown, type Inline } from "@/lib/markdown";
import { DOCUMENT_LAYOUT, type SectionKey } from "@/lib/proposal/sections";

export type PdfInput = {
  clientName: string;
  companyName: string;
  salespersonName: string;
  callDate: string; // already formatted, e.g. "28 December 2026"
  approvedOn: string | null;
  sections: Record<SectionKey, string>;
};

// Koya Studio colours (D45). Headings and body are set in Times, the PDF's built-in serif,
// to match the Newsreader document on screen without shipping font files.
const INK = "#16222B";
const SOFT = "#4F5D67";
const FAINT = "#5F6B74";
const PRIMARY = "#0D4651";
const PAPER = "#FDFCF7";
const LINE = "#E7E9EB";
const SUN_TINT = "#FBF4E6";
const SUN_INK = "#8F5D14";

const styles = StyleSheet.create({
  // No page-wide lineHeight: in react-pdf it hides the fixed footer, so paragraphs and list items set a fixed 18pt (about 1.55 times 11.5pt). A unitless value on them compounds through nested text.
  page: { paddingTop: 48, paddingBottom: 56, paddingHorizontal: 0, fontFamily: "Times-Roman", fontSize: 11.5, color: "#25323B" },
  // The cover bleeds to the top edge of page 1; later pages keep a 48pt top margin.
  cover: { backgroundColor: PAPER, marginTop: -48, paddingHorizontal: 56, paddingTop: 52, paddingBottom: 34, marginBottom: 26, borderBottomWidth: 1, borderBottomColor: LINE },
  brand: { fontFamily: "Helvetica-Bold", fontSize: 8.5, color: PRIMARY, letterSpacing: 1.8 },
  kicker: { marginTop: 30, fontFamily: "Helvetica", fontSize: 9.5, color: FAINT },
  title: { fontFamily: "Times-Roman", fontSize: 30, color: INK, marginTop: 4, lineHeight: 1.1 },
  company: { fontFamily: "Times-Roman", fontSize: 15, color: SOFT, marginTop: 3 },
  meta: { marginTop: 18, fontFamily: "Helvetica", fontSize: 9, color: FAINT },
  approved: { marginTop: 8, fontFamily: "Helvetica-Bold", fontSize: 9, color: PRIMARY },
  body: { paddingHorizontal: 56 },
  section: { marginBottom: 18 },
  sectionHead: { marginBottom: 8 },
  number: { fontFamily: "Helvetica-Bold", fontSize: 8.5, color: FAINT, marginBottom: 2 },
  h2: { fontFamily: "Times-Roman", fontSize: 18, color: INK },
  h3: { fontFamily: "Times-Bold", fontSize: 12.5, color: INK, marginTop: 6, marginBottom: 4 },
  p: { marginBottom: 6, lineHeight: "18pt" },
  li: { flexDirection: "row", marginBottom: 3 },
  bullet: { width: 14, color: PRIMARY, lineHeight: "18pt" },
  liText: { flex: 1, lineHeight: "18pt" },
  gap: { backgroundColor: SUN_TINT, color: SUN_INK, fontFamily: "Helvetica-Bold", fontSize: 10 },
  bold: { fontFamily: "Times-Bold", color: INK },
  signature: { marginTop: 10, paddingTop: 14, borderTopWidth: 1, borderTopColor: LINE },
  footer: { position: "absolute", bottom: 24, left: 56, right: 56, fontFamily: "Helvetica", fontSize: 8, color: FAINT },
});

function Inlines({ inlines }: { inlines: Inline[] }) {
  return (
    <>
      {inlines.map((i, n) =>
        i.type === "bold" ? (
          <Text key={n} style={styles.bold}>
            {i.text}
          </Text>
        ) : i.type === "gap" ? (
          <Text key={n} style={styles.gap}>
            {i.text}
          </Text>
        ) : (
          <Text key={n}>{i.text}</Text>
        ),
      )}
    </>
  );
}

function Body({ markdown }: { markdown: string }) {
  return (
    <>
      {parseMarkdown(markdown).map((block, n) => {
        if (block.type === "heading") {
          return (
            <Text key={n} style={styles.h3}>
              <Inlines inlines={block.inlines} />
            </Text>
          );
        }
        if (block.type === "list") {
          return (
            <View key={n} style={{ marginBottom: 6 }}>
              {block.items.map((item, k) => (
                <View key={k} style={styles.li} wrap={false}>
                  <Text style={styles.bullet}>{block.ordered ? `${k + 1}.` : "•"}</Text>
                  <Text style={styles.liText}>
                    <Inlines inlines={item} />
                  </Text>
                </View>
              ))}
            </View>
          );
        }
        return (
          <Text key={n} style={styles.p}>
            <Inlines inlines={block.inlines} />
          </Text>
        );
      })}
    </>
  );
}

export function ProposalDocument(input: PdfInput) {
  return (
    <Document title={`Proposal for ${input.companyName}`} author="Koya Talent" creator="Koya Proposals">
      <Page size="A4" style={styles.page}>
        {/* The footer comes first so react-pdf repeats it on every page (fixed). */}
        <Text
          style={styles.footer}
          fixed
          render={({ pageNumber, totalPages }) => `Koya Talent · Proposal for ${input.companyName} · Page ${pageNumber} of ${totalPages}`}
        />
        <View style={styles.cover}>
          <Text style={styles.brand}>KOYA TALENT</Text>
          <Text style={styles.kicker}>Proposal for</Text>
          <Text style={styles.title}>{input.clientName}</Text>
          <Text style={styles.company}>{input.companyName}</Text>
          <Text style={styles.meta}>
            Prepared by {input.salespersonName} · Date: {input.callDate}
          </Text>
          {input.approvedOn && <Text style={styles.approved}>Approved by Koya Talent on {input.approvedOn}</Text>}
        </View>

        <View style={styles.body}>
          {DOCUMENT_LAYOUT.map((section) => (
            // A short section is kept whole on one page; a long one may break, but never right after its heading.
            <View key={section.number} style={styles.section} wrap={section.parts.reduce((n, part) => n + (input.sections[part.key] ?? "").length, 0) > 900}>
              {/* minPresenceAhead: never leave a heading alone at the bottom of a page. */}
              <View style={styles.sectionHead} wrap={false} minPresenceAhead={70}>
                <Text style={styles.number}>{section.number}</Text>
                <Text style={styles.h2}>{section.title}</Text>
              </View>
              {section.parts.map((part) => (
                <View key={part.key}>
                  {part.subheading && (
                    <Text style={styles.h3} minPresenceAhead={40}>
                      {part.subheading}
                    </Text>
                  )}
                  <Body markdown={input.sections[part.key] ?? ""} />
                </View>
              ))}
            </View>
          ))}

          <View style={styles.signature} wrap={false}>
            <Text>Warm regards,</Text>
            <Text style={{ marginTop: 10, fontFamily: "Times-Bold", color: INK }}>{input.salespersonName}</Text>
            <Text style={{ color: SOFT }}>Koya Talent</Text>
          </View>
        </View>

      </Page>
    </Document>
  );
}

export async function renderProposalPdf(input: PdfInput): Promise<Buffer> {
  return renderToBuffer(<ProposalDocument {...input} />);
}

/** "Proposal - Brightpath Logistics.pdf" with only safe filename characters. */
export function pdfFilename(companyName: string): string {
  const safe = companyName.replace(/[^A-Za-z0-9 ._-]+/g, "").replace(/\s+/g, " ").trim().slice(0, 80) || "Koya Talent";
  return `Proposal - ${safe}.pdf`;
}
