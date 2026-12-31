// Loads what the fact check compares against (A6, D55). Used by the proposal page (read as the
// signed-in user) and by the service (secret-key client), so both see exactly the same flags.
// Open flags are never stored: they are worked out from the current text every time, so they
// can never be stale. Only a person's decisions are stored (dismissed with a reason, or typed by hand).
import type { SupabaseClient } from "@supabase/supabase-js";
import { INTAKE_FIELDS } from "@/lib/intake";
import { buildAllowed, checkText, extractFacts, keyOf, type AllowedFacts, type FactFlag } from "./fact-check";

export type DismissedFlag = {
  id: string;
  section_id: string;
  flagged_value: string;
  dismiss_reason: string;
  dismissed_by: string;
  dismissed_at: string;
};

/** What the salesperson attached: shown in the rail so they can see Claude had it (R4, E8). */
export type MaterialSummary = { kind: "text" | "file"; filename: string | null; chars: number };
export type FactContext = { allowed: AllowedFacts; dismissed: DismissedFlag[]; materials: MaterialSummary[] };

export function intakeText(intake: Record<string, unknown> | null | undefined): string {
  if (!intake) return "";
  return INTAKE_FIELDS.map((f) => (typeof intake[f] === "string" ? (intake[f] as string) : "")).join("\n");
}

export class FactContextError extends Error {
  constructor(what: string) {
    super(`The fact check could not load ${what}.`);
    this.name = "FactContextError";
  }
}

/** Throws FactContextError if anything cannot be read: callers fail closed (submit and approve refuse). */
export async function loadFactContext(db: SupabaseClient, proposalId: string, intake: Record<string, unknown> | null | undefined): Promise<FactContext> {
  const [materials, terms, flags] = await Promise.all([
    db.from("supporting_materials").select("kind, filename, extracted_text").eq("proposal_id", proposalId).order("created_at"),
    db.from("standard_terms").select("body").eq("active", true).order("position"),
    db
      .from("fact_check_flags")
      .select("id, section_id, flagged_value, dismiss_reason, dismissed_by, dismissed_at")
      .eq("proposal_id", proposalId)
      .eq("status", "dismissed")
      .order("dismissed_at", { ascending: false }),
  ]);
  if (materials.error) throw new FactContextError("the supporting notes");
  if (terms.error) throw new FactContextError("the standard terms");
  if (flags.error) throw new FactContextError("the checked values");

  const dismissed = (flags.data ?? []) as DismissedFlag[];
  const confirmedKeys = dismissed.map((d) => keyOf(d.flagged_value)).filter((k): k is string => k !== null);
  const allowed = buildAllowed({
    intakeText: intakeText(intake),
    supportingText: (materials.data ?? []).map((m) => m.extracted_text as string).join("\n\n"),
    termsText: (terms.data ?? []).map((t) => t.body as string).join("\n"),
    confirmedKeys,
  });
  const attached = ((materials.data ?? []) as { kind?: unknown; filename?: unknown; extracted_text?: unknown }[]).map((m) => ({ kind: m.kind === "file" ? ("file" as const) : ("text" as const), filename: (m.filename as string | null) ?? null, chars: String(m.extracted_text ?? "").length }));
  return { allowed, dismissed, materials: attached };
}

export type SectionFlags = { sectionId: string; key: string; flags: FactFlag[] };

export function flagsFor(sections: { id: string; key: string; content: string }[], allowed: AllowedFacts): SectionFlags[] {
  return sections.map((s) => ({ sectionId: s.id, key: s.key, flags: checkText(s.content, allowed) })).filter((s) => s.flags.length > 0);
}

export const countFlags = (list: SectionFlags[]) => list.reduce((n, s) => n + s.flags.length, 0);

/** The checked-by-a-person list shows only values still in the text: once a restore or edit removes
 *  "8 weeks", its old confirmation is not shown any more (side-panel finding). It stays stored, so
 *  bringing the value back does not flag it again. */
export function stillPresent<T extends { section_id: string; flagged_value: string }>(checked: T[], sections: { id: string; content: string }[]): T[] {
  const keysBySection = new Map(sections.map((s) => [s.id, new Set(extractFacts(s.content).map((f) => f.key))]));
  const anywhere = new Set([...keysBySection.values()].flatMap((k) => [...k]));
  return checked.filter((d) => {
    const key = keyOf(d.flagged_value);
    if (!key) return false;
    return (keysBySection.get(d.section_id) ?? anywhere).has(key);
  });
}
