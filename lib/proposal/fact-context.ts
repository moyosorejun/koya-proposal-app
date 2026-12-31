// Loads what the fact check compares against (A6, D55). Used by the proposal page (read as the
// signed-in user) and by the service (secret-key client), so both see exactly the same flags.
// Open flags are never stored: they are worked out from the current text every time, so they
// can never be stale. Only a person's decisions are stored (dismissed with a reason, or typed by hand).
import type { SupabaseClient } from "@supabase/supabase-js";
import { INTAKE_FIELDS } from "@/lib/intake";
import { buildAllowed, checkText, keyOf, type AllowedFacts, type FactFlag } from "./fact-check";

export type DismissedFlag = {
  id: string;
  section_id: string;
  flagged_value: string;
  dismiss_reason: string;
  dismissed_by: string;
  dismissed_at: string;
};

export type FactContext = { allowed: AllowedFacts; dismissed: DismissedFlag[] };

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
    db.from("supporting_materials").select("extracted_text").eq("proposal_id", proposalId).order("created_at"),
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
  return { allowed, dismissed };
}

export type SectionFlags = { sectionId: string; key: string; flags: FactFlag[] };

export function flagsFor(sections: { id: string; key: string; content: string }[], allowed: AllowedFacts): SectionFlags[] {
  return sections.map((s) => ({ sectionId: s.id, key: s.key, flags: checkText(s.content, allowed) })).filter((s) => s.flags.length > 0);
}

export const countFlags = (list: SectionFlags[]) => list.reduce((n, s) => n + s.flags.length, 0);
