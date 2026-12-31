// The 7 stored sections (03, database) and how they render as the template's
// 6 numbered sections (08 "Document structure", D26).

export const SECTION_KEYS = [
  "introduction",
  "project_scope",
  "recommended_approach",
  "deliverables",
  "timeline",
  "pricing",
  "next_steps",
] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

export const SECTION_LABELS: Record<SectionKey, string> = {
  introduction: "Introduction",
  project_scope: "Project Scope",
  recommended_approach: "Recommended Approach",
  deliverables: "Deliverables",
  timeline: "Timeline",
  pricing: "Pricing",
  next_steps: "Next Steps",
};

export function isSectionKey(v: unknown): v is SectionKey {
  return typeof v === "string" && (SECTION_KEYS as readonly string[]).includes(v);
}

/** Position 1 to 7, as stored in proposal_sections.position. */
export const sectionPosition = (key: SectionKey) => SECTION_KEYS.indexOf(key) + 1;

/** The client page and PDF layout: 6 numbered headings; number 2 holds two stored sections. */
export type RenderedSection = { number: number; title: string; parts: { key: SectionKey; subheading: string | null }[] };

export const DOCUMENT_LAYOUT: RenderedSection[] = [
  { number: 1, title: "Introduction", parts: [{ key: "introduction", subheading: null }] },
  {
    number: 2,
    title: "Proposed Solution",
    parts: [
      { key: "project_scope", subheading: "Project Scope" },
      { key: "recommended_approach", subheading: "Recommended Approach" },
    ],
  },
  { number: 3, title: "Deliverables", parts: [{ key: "deliverables", subheading: null }] },
  { number: 4, title: "Timeline", parts: [{ key: "timeline", subheading: null }] },
  { number: 5, title: "Pricing", parts: [{ key: "pricing", subheading: null }] },
  { number: 6, title: "Next Steps", parts: [{ key: "next_steps", subheading: null }] },
];

/** `[Needs input: ...]` markers (R3, A5), in any capitalisation, so "[needs input: x]" still blocks approval. */
export const NEEDS_INPUT = /\[\s*needs\s+input\s*:\s*([^\]]*)\]/gi;

export function findNeedsInput(text: string): string[] {
  return [...text.matchAll(NEEDS_INPUT)].map((m) => m[1].trim());
}

export type GapMarker = { raw: string; what: string; index: number };

/** Each marker as written, with what it asks for and where it starts (D43: one answer box per gap). */
export function gapMarkers(text: string): GapMarker[] {
  return [...text.matchAll(NEEDS_INPUT)].map((m) => ({ raw: m[0], what: m[1].trim() || "missing detail", index: m.index ?? 0 }));
}

/**
 * Puts an answer in place of one marker. Returns null when that exact marker is no longer at that
 * place (someone changed the section), so a stale answer never lands in the wrong spot.
 */
export function answerMarker(text: string, marker: { raw: string; index: number }, answer: string): string | null {
  if (text.slice(marker.index, marker.index + marker.raw.length) !== marker.raw) return null;
  return text.slice(0, marker.index) + answer + text.slice(marker.index + marker.raw.length);
}
