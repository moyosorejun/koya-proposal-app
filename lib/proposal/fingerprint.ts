// The approval fingerprint (03, CLAUDE.md rule 4): SHA-256 of every section's content,
// in the fixed section order. Approve stores it; send refuses if it no longer matches.
import { createHash } from "node:crypto";
import { SECTION_KEYS, type SectionKey } from "./sections";

export function contentFingerprint(sections: { key: string; content: string }[]): string {
  const byKey = new Map(sections.map((s) => [s.key, s.content]));
  const hash = createHash("sha256");
  for (const key of SECTION_KEYS as readonly SectionKey[]) {
    const content = byKey.get(key) ?? "";
    // Length-prefixed, so moving text between sections changes the fingerprint.
    hash.update(`${key}:${Buffer.byteLength(content, "utf8")}:${content}\n`);
  }
  return hash.digest("hex");
}
