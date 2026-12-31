// The Claude usage panel (A11): spend against the program's $75 cap, read only from ai_calls.
// The summary is pure, so it is unit tested; the loader is one query.
import type { Db } from "@/lib/proposal/service";

export const BUDGET_USD = 75;

export type UsageRow = {
  proposal_id: string | null;
  purpose: string;
  model: string;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number | string;
  duration_ms: number;
  status: string;
  created_at: string;
};

export type UsageSummary = {
  calls: number;
  succeeded: number;
  spend: number;
  budgetUsed: number;
  inputTokens: number;
  outputTokens: number;
  avgPerProposal: number | null;
  proposals: number;
  byPurpose: { purpose: string; calls: number; spend: number }[];
  slowest: { ms: number; purpose: string; at: string } | null;
  avgGenerateMs: number | null;
  latest: UsageRow[];
};

export function summariseUsage(rows: UsageRow[]): UsageSummary {
  const cost = (r: UsageRow) => Number(r.cost_usd) || 0;
  const spend = rows.reduce((s, r) => s + cost(r), 0);
  const perProposal = new Map<string, number>();
  for (const r of rows) if (r.proposal_id) perProposal.set(r.proposal_id, (perProposal.get(r.proposal_id) ?? 0) + cost(r));
  const purposes = new Map<string, { calls: number; spend: number }>();
  for (const r of rows) {
    const p = purposes.get(r.purpose) ?? { calls: 0, spend: 0 };
    p.calls++;
    p.spend += cost(r);
    purposes.set(r.purpose, p);
  }
  const slow = rows.reduce<UsageRow | null>((m, r) => (!m || r.duration_ms > m.duration_ms ? r : m), null);
  const generates = rows.filter((r) => r.purpose === "generate" && r.status === "success");
  return {
    calls: rows.length,
    succeeded: rows.filter((r) => r.status === "success").length,
    spend,
    budgetUsed: spend / BUDGET_USD,
    inputTokens: rows.reduce((s, r) => s + (r.input_tokens || 0), 0),
    outputTokens: rows.reduce((s, r) => s + (r.output_tokens || 0), 0),
    proposals: perProposal.size,
    // Every call, Fill from document included: a Fill is part of preparing a proposal even though it
    // runs before the proposal exists (final-run finding 3).
    avgPerProposal: perProposal.size ? spend / perProposal.size : null,
    byPurpose: [...purposes.entries()].map(([purpose, v]) => ({ purpose, ...v })).sort((a, b) => b.spend - a.spend),
    slowest: slow ? { ms: slow.duration_ms, purpose: slow.purpose, at: slow.created_at } : null,
    avgGenerateMs: generates.length ? Math.round(generates.reduce((s, r) => s + r.duration_ms, 0) / generates.length) : null,
    latest: [...rows].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 10),
  };
}

export async function loadUsage(db: Db): Promise<{ ok: true; summary: UsageSummary } | { ok: false; error: string }> {
  const { data, error } = await db
    .from("ai_calls")
    .select("proposal_id, purpose, model, input_tokens, output_tokens, cost_usd, duration_ms, status, created_at")
    .order("created_at", { ascending: false })
    .limit(5000);
  if (error) return { ok: false, error: error.message };
  return { ok: true, summary: summariseUsage((data ?? []) as UsageRow[]) };
}

/** "$0.0412" for small sums, "$3.20" above a dollar. */
export const usd = (n: number) => (n < 1 ? `$${n.toFixed(4)}` : `$${n.toFixed(2)}`);
