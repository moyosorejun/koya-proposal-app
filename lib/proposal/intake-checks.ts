// Two warnings shown on the intake's Review step, before anything is created. Pure code, no AI.
import { extractFacts } from "./fact-check";

// ---------------------------------------------------------------- duplicates (A18, E38)

export const DUPLICATE_WINDOW_DAYS = 14;

export type OpenProposal = { id: string; company_name: string; client_email: string; status: string; created_at: string; owner?: string | null };

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * An open proposal (not yet sent) for the same client email or the same company, created in the last
 * 14 days. Newest first. A sent proposal is finished business, so a new one for that client is normal.
 */
export function findDuplicates(rows: OpenProposal[], typed: { company: string; email: string }, now: Date = new Date()): OpenProposal[] {
  const since = now.getTime() - DUPLICATE_WINDOW_DAYS * 24 * 3600_000;
  const company = norm(typed.company);
  const email = norm(typed.email);
  if (!company && !email) return [];
  return rows
    .filter((r) => r.status !== "sent" && Date.parse(r.created_at) >= since)
    .filter((r) => (email && norm(r.client_email) === email) || (company && norm(r.company_name) === company))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

// ---------------------------------------------------------------- price consistency

/**
 * Prices in the supporting notes that the pricing field does not contain, e.g. the notes say
 * "$12,000" while the pricing field says "$9,800 fixed fee". The proposal always uses the pricing
 * field (the notes are never a source of prices, D55); this only asks the salesperson which is right.
 */
export function priceMismatch(pricingField: string, supportingText: string): { notes: string[]; field: string[] } | null {
  const money = (t: string) => extractFacts(t).filter((f) => f.kind === "money" && !f.malformed);
  const field = money(pricingField);
  const fieldKeys = new Set(field.map((f) => f.key));
  const seen = new Set<string>();
  const notes = money(supportingText).filter((f) => !fieldKeys.has(f.key) && !seen.has(f.key) && seen.add(f.key));
  if (notes.length === 0) return null;
  return { notes: notes.map((f) => f.raw).slice(0, 5), field: field.map((f) => f.raw).slice(0, 5) };
}
