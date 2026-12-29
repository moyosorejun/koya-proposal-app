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

const INK = "#0E1A3D";
const SOFT = "#4A5578";
const PRIMARY = "#2648E8";
const TINT = "#EDF1FF";
const LINE = "#E4E7F0";
const SUN_TINT = "#FFF4DE";
const SUN_INK = "#7A4E00";

const styles = StyleSheet.create({
  page: { paddingTop: 0, paddingBottom: 56, paddingHorizontal: 0, fontFamily: "Helvetica", fontSize: 10.5, color: INK, lineHeight: 1.55 },
  cover: { backgroundColor: TINT, paddingHorizontal: 56, paddingTop: 48, paddingBottom: 32, marginBottom: 28 },
  brand: { fontFamily: "Helvetica-Bold", fontSize: 11, color: PRIMARY, letterSpacing: 0.5 },
  kicker: { marginTop: 28, fontSize: 10, color: SOFT },
  title: { fontFamily: "Helvetica-Bold", fontSize: 26, color: INK, marginTop: 4, lineHeight: 1.2 },
  meta: { marginTop: 14, fontSize: 10, color: SOFT },
  approved: { marginTop: 10, fontSize: 9, color: PRIMARY, fontFamily: "Helvetica-Bold" },
  body: { paddingHorizontal: 56 },
  section: { marginBottom: 18 },
  sectionHead: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  number: { width: 20, height: 20, borderRadius: 5, backgroundColor: TINT, color: PRIMARY, fontFamily: "Helvetica-Bold", fontSize: 10, textAlign: "center", paddingTop: 4, marginRight: 8 },
  h2: { fontFamily: "Helvetica-Bold", fontSize: 14, color: INK },
  h3: { fontFamily: "Helvetica-Bold", fontSize: 11.5, color: INK, marginTop: 6, marginBottom: 4 },
  p: { marginBottom: 6 },
  li: { flexDirection: "row", marginBottom: 3 },
  bullet: { width: 14, color: PRIMARY },
  liText: { flex: 1 },
  gap: { backgroundColor: SUN_TINT, color: SUN_INK, fontFamily: "Helvetica-Bold" },
  bold: { fontFamily: "Helvetica-Bold" },
  signature: { marginTop: 10, paddingTop: 14, borderTopWidth: 1, borderTopColor: LINE },
  footer: { position: "absolute", bottom: 24, left: 56, right: 56, fontSize: 8.5, color: SOFT, flexDirection: "row", justifyContent: "space-between" },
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
        <View style={styles.cover}>
          <Text style={styles.brand}>KOYA TALENT</Text>
          <Text style={styles.kicker}>Proposal for</Text>
          <Text style={styles.title}>{input.clientName}</Text>
          <Text style={{ fontSize: 13, color: SOFT, marginTop: 2 }}>{input.companyName}</Text>
          <Text style={styles.meta}>
            Prepared by {input.salespersonName} · Date: {input.callDate}
          </Text>
          {input.approvedOn && <Text style={styles.approved}>Approved by Koya Talent on {input.approvedOn}</Text>}
        </View>

        <View style={styles.body}>
          {DOCUMENT_LAYOUT.map((section) => (
            <View key={section.number} style={styles.section}>
              <View style={styles.sectionHead} wrap={false}>
                <Text style={styles.number}>{section.number}</Text>
                <Text style={styles.h2}>{section.title}</Text>
              </View>
              {section.parts.map((part) => (
                <View key={part.key}>
                  {part.subheading && <Text style={styles.h3}>{part.subheading}</Text>}
                  <Body markdown={input.sections[part.key] ?? ""} />
                </View>
              ))}
            </View>
          ))}

          <View style={styles.signature} wrap={false}>
            <Text>Warm regards,</Text>
            <Text style={{ marginTop: 10, fontFamily: "Helvetica-Bold" }}>{input.salespersonName}</Text>
            <Text style={{ color: SOFT }}>Koya Talent</Text>
          </View>
        </View>

        <View style={styles.footer} fixed>
          <Text>Koya Talent · Proposal for {input.companyName}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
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
