// Loads what the dashboard needs, read as the signed-in user (RLS read policies, D17),
// so this code can never change anything. The logic lives in ./dashboard.ts.
import "server-only";
import { cache } from "react";
import { isProposalStatus } from "@/lib/status";
import { createClient } from "@/lib/supabase/server";
import { findNeedsInput } from "./sections";
import type { DashFacts, DashProposal, Person } from "./dashboard";

/** The dashboard shows the most recent 300 proposals. Older ones stay in the database and the log. */
export const DASHBOARD_LIMIT = 300;

const GAP_STATUSES = ["draft", "generating", "generation_failed", "in_review", "pending_approval"];

export type DashboardData = { ok: true; rows: DashProposal[]; facts: DashFacts } | { ok: false };

/** Cached per request, so the sidebar's approval count and the page share one set of reads. */
export const loadDashboard = cache(async (): Promise<DashboardData> => {
  const db = await createClient();
  const { data, error } = await db
    .from("proposals")
    .select("id, company_name, client_name, status, created_by, created_at, updated_at, status_changed_at, approved_at, approved_by, sent_at, first_viewed_at, view_count")
    .order("updated_at", { ascending: false })
    .limit(DASHBOARD_LIMIT);
  if (error || !data) return { ok: false };

  const rows = data.filter((r) => isProposalStatus(r.status)) as DashProposal[];
  const ids = rows.map((r) => r.id);
  const gapIds = rows.filter((r) => GAP_STATUSES.includes(r.status)).map((r) => r.id);
  const failedIds = rows.filter((r) => r.status === "send_failed").map((r) => r.id);

  const [sectionsRes, commentsRes, submittedRes, deliveriesRes, profilesRes] = await Promise.all([
    gapIds.length ? db.from("proposal_sections").select("proposal_id, content").in("proposal_id", gapIds) : Promise.resolve({ data: [], error: null }),
    ids.length ? db.from("approval_comments").select("proposal_id, author_id, created_at").in("proposal_id", ids).order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
    ids.length
      ? db.from("proposal_events").select("proposal_id, created_at").eq("type", "submitted").in("proposal_id", ids).order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    failedIds.length
      ? db.from("deliveries").select("proposal_id, status, created_at").in("proposal_id", failedIds).order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    db.from("profiles").select("id, full_name, role"),
  ]);
  if (sectionsRes.error || commentsRes.error || submittedRes.error || deliveriesRes.error || profilesRes.error) return { ok: false };

  const gaps = new Map<string, number>();
  for (const s of (sectionsRes.data ?? []) as { proposal_id: string; content: string }[]) {
    gaps.set(s.proposal_id, (gaps.get(s.proposal_id) ?? 0) + findNeedsInput(s.content).length);
  }

  const lastComment = new Map<string, { at: string; authorId: string }>();
  for (const c of (commentsRes.data ?? []) as { proposal_id: string; author_id: string; created_at: string }[]) {
    if (!lastComment.has(c.proposal_id)) lastComment.set(c.proposal_id, { at: c.created_at, authorId: c.author_id });
  }

  const lastSubmittedAt = new Map<string, string>();
  for (const e of (submittedRes.data ?? []) as { proposal_id: string; created_at: string }[]) {
    if (!lastSubmittedAt.has(e.proposal_id)) lastSubmittedAt.set(e.proposal_id, e.created_at);
  }

  const uncertain = new Set<string>();
  const seenDelivery = new Set<string>();
  for (const d of (deliveriesRes.data ?? []) as { proposal_id: string; status: string }[]) {
    if (seenDelivery.has(d.proposal_id)) continue;
    seenDelivery.add(d.proposal_id);
    if (d.status === "uncertain") uncertain.add(d.proposal_id);
  }

  const people = new Map<string, Person>();
  for (const p of (profilesRes.data ?? []) as { id: string; full_name: string; role: string }[]) {
    people.set(p.id, { name: p.full_name, role: p.role === "approver" ? "approver" : "salesperson" });
  }

  return { ok: true, rows, facts: { gaps, lastComment, lastSubmittedAt, uncertain, people } };
});
