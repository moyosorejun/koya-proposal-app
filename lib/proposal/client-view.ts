// The public client page /p/[token] (A12, A23, E32, E33, E44, E45).
// Read with the secret-key client after checking the token (anon has no access, D17).
// Only sent, not revoked, not expired proposals are shown; every other case leaks nothing.
import "server-only";
import { logEvent } from "@/lib/events";
import { contentFingerprint } from "./fingerprint";
import type { Db, ProposalRow, SectionRow } from "./service";
import { loadSections } from "./service";

export type ClientViewState =
  | { kind: "not_found" }
  | { kind: "revoked"; salespersonName: string }
  | { kind: "expired"; salespersonName: string; proposalId: string }
  | { kind: "unavailable"; salespersonName: string }
  | { kind: "ok"; proposal: ProposalRow; sections: SectionRow[] };

/** A share token is 32 random bytes in base64url: exactly 43 characters. Anything else is not looked up. */
export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export async function loadClientView(db: Db, token: string, now: Date = new Date()): Promise<ClientViewState> {
  if (!TOKEN_PATTERN.test(token)) return { kind: "not_found" };
  const { data, error } = await db
    .from("proposals")
    .select(
      "id, created_by, client_name, client_email, company_name, date_of_call, salesperson_name, intake, status, approved_by, approved_at, approved_fingerprint, share_token, share_revoked, sent_at, expires_at, last_error",
    )
    .eq("share_token", token)
    .maybeSingle();
  if (error) throw new Error("The proposal could not be loaded.");
  if (!data || data.status !== "sent") return { kind: "not_found" };
  const proposal = data as ProposalRow;
  if (proposal.share_revoked) return { kind: "revoked", salespersonName: proposal.salesperson_name };
  if (proposal.expires_at && new Date(proposal.expires_at) <= now) return { kind: "expired", salespersonName: proposal.salesperson_name, proposalId: proposal.id };
  const sections = await loadSections(db, proposal.id);
  // CLAUDE.md rule 4, last line of defence: the client only ever sees the text that was approved.
  // If the stored sections no longer match the approval fingerprint, show nothing and raise an alert.
  if (!proposal.approved_fingerprint || contentFingerprint(sections) !== proposal.approved_fingerprint) {
    await logEvent({
      type: "client_view_blocked",
      status: "error",
      message: "The client link was opened, but the text no longer matches what was approved, so it was not shown.",
      proposalId: proposal.id,
    });
    return { kind: "unavailable", salespersonName: proposal.salesperson_name };
  }
  return { kind: "ok", proposal, sections };
}

/** "mobile" or "desktop" from the user agent. Nothing else about the visitor is stored (no IP, A23). */
export function deviceType(userAgent: string | null): "mobile" | "desktop" | "unknown" {
  if (!userAgent) return "unknown";
  return /Mobi|Android|iPhone|iPad|iPod/i.test(userAgent) ? "mobile" : "desktop";
}

/**
 * Counts a client view (A23, E44). Team members who are signed in are not counted.
 * The count is raised inside the database (record_client_view), never read-then-write.
 */
export async function recordClientView(db: Db, proposalId: string, opts: { isTeamMember: boolean; userAgent: string | null }) {
  if (opts.isTeamMember) return { counted: false as const };
  const { data, error } = await db.rpc("record_client_view", { p_proposal_id: proposalId });
  if (error) {
    await logEvent({ type: "client_view_log_failed", status: "error", message: "A client view could not be counted.", proposalId, detail: { error: error.message } });
    return { counted: false as const };
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (row?.is_first_view) {
    await logEvent({
      type: "client_viewed",
      status: "success",
      message: `The client opened the proposal for the first time (${deviceType(opts.userAgent)}).`,
      proposalId,
      detail: { device: deviceType(opts.userAgent) },
    });
  }
  return { counted: true as const, firstView: Boolean(row?.is_first_view), totalViews: Number(row?.total_views ?? 0) };
}

/** A25 / E45: logs "link_expired" the first time an expired link is opened, not on every visit. */
export async function logExpiredOnce(db: Db, proposalId: string): Promise<void> {
  const { count, error } = await db
    .from("proposal_events")
    .select("id", { count: "exact", head: true })
    .eq("proposal_id", proposalId)
    .eq("type", "link_expired");
  if (error || (count ?? 0) > 0) return;
  await logEvent({
    type: "link_expired",
    status: "info",
    message: "The client opened the proposal link after it expired and saw the expiry notice.",
    proposalId,
  });
}
