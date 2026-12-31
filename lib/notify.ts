import "server-only";
// Internal notification emails (A24, E46). Sent after the main action has answered (inside Next's
// after()), so a slow or failing email never delays or blocks submit, approve, request changes or a
// client view. Every outcome is written to the proposal's Activity: notification_sent,
// notification_failed (with the reason) or notification_skipped.
//
// Recipients must be koyaops+ addresses (Mo, 31 Dec): this is a test deployment, and no real
// colleague's inbox should get mail from it. Anything else is skipped and logged, never sent.
import { sendMail } from "@/lib/email/send";
import { logEvent } from "@/lib/events";
import type { Db } from "@/lib/proposal/service";

export type NotifyKind = "submitted" | "approved" | "changes_requested" | "client_viewed";

export type NotifyProposal = { id: string; company_name: string; client_name: string; created_by: string };

/** Only koyaops+ addresses may receive internal notifications from this deployment. */
export const isAllowedRecipient = (email: string) => /^koyaops\+[^@\s]+@gmail\.com$/i.test(email.trim());

const SUBJECT: Record<NotifyKind, (p: NotifyProposal) => string> = {
  submitted: (p) => `Approval needed: proposal for ${p.company_name}`,
  approved: (p) => `Approved: proposal for ${p.company_name}`,
  changes_requested: (p) => `Changes requested: proposal for ${p.company_name}`,
  client_viewed: (p) => `${p.client_name} opened the proposal for ${p.company_name}`,
};

const LINE: Record<NotifyKind, (p: NotifyProposal, actor: string | null) => string> = {
  submitted: (p, actor) => `${actor ?? "A salesperson"} submitted the proposal for ${p.company_name} and it is waiting for your approval.`,
  approved: (p, actor) => `${actor ?? "An approver"} approved the proposal for ${p.company_name}. You can now send it to the client.`,
  changes_requested: (p, actor) => `${actor ?? "An approver"} asked for changes to the proposal for ${p.company_name}. Their comment is on the proposal page.`,
  client_viewed: (p) => `${p.client_name} opened the proposal for ${p.company_name} for the first time.`,
};

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/** Who gets this notification: approvers for a submission, otherwise the owner. Never the person who acted. */
async function recipientsFor(db: Db, kind: NotifyKind, p: NotifyProposal, actorId: string | null): Promise<string[]> {
  if (kind === "submitted") {
    const { data, error } = await db.from("profiles").select("id").eq("role", "approver");
    if (error) throw new Error(`approvers could not be read: ${error.message}`);
    return ((data ?? []) as { id: string }[]).map((r) => r.id).filter((id) => id !== actorId && id !== p.created_by);
  }
  return p.created_by === actorId ? [] : [p.created_by];
}

async function emailOf(db: Db, userId: string): Promise<string | null> {
  const { data, error } = await db.auth.admin.getUserById(userId);
  if (error) throw new Error(`email lookup failed: ${error.message}`);
  return data?.user?.email ?? null;
}

/**
 * Sends one kind of notification for one proposal. Never throws: every failure becomes a
 * notification_failed event on the proposal, so it shows in Activity (E46).
 */
export async function notify(
  db: Db,
  kind: NotifyKind,
  p: NotifyProposal,
  opts: { actorId: string | null; actorName?: string | null; appBaseUrl: string },
): Promise<{ sent: number; failed: number; skipped: number }> {
  const tally = { sent: 0, failed: 0, skipped: 0 };
  const log = (type: string, status: "success" | "error" | "info", message: string, detail: Record<string, unknown>) =>
    logEvent({ type, status, message, proposalId: p.id, actorId: opts.actorId, detail: { kind, ...detail } }).catch(() => undefined);

  let ids: string[];
  try {
    ids = await recipientsFor(db, kind, p, opts.actorId);
  } catch (err) {
    tally.failed++;
    await log("notification_failed", "error", `The "${SUBJECT[kind](p)}" notification was not sent: the recipients could not be read. The step itself worked.`, { error: String(err) });
    return tally;
  }

  const link = `${opts.appBaseUrl.replace(/\/$/, "")}/proposals/${p.id}`;
  const line = LINE[kind](p, opts.actorName ?? null);
  for (const id of ids) {
    let to: string | null;
    try {
      to = await emailOf(db, id);
    } catch (err) {
      tally.failed++;
      await log("notification_failed", "error", "A notification was not sent: the recipient's email could not be looked up. The step itself worked.", { error: String(err) });
      continue;
    }
    if (!to || !isAllowedRecipient(to)) {
      tally.skipped++;
      await log("notification_skipped", "info", "A notification was not sent: only koyaops+ addresses receive notifications from this deployment.", { recipient_allowed: false });
      continue;
    }
    const r = await sendMail({
      to,
      subject: SUBJECT[kind](p),
      text: `${line}\n\nOpen it: ${link}\n\nKoya Talent Proposals`,
      html: `<p>${escapeHtml(line)}</p><p><a href="${escapeHtml(link)}">Open the proposal</a></p><p style="color:#4d5963">Koya Talent Proposals</p>`,
    }).catch((err: unknown) => ({ ok: false as const, code: "exception", message: String(err) }));
    if (r.ok) {
      tally.sent++;
      await log("notification_sent", "success", `Notification emailed to ${to}: "${SUBJECT[kind](p)}".`, { to });
    } else {
      tally.failed++;
      await log("notification_failed", "error", `The notification to ${to} was not sent (${r.message}). The step itself worked.`, { to, code: "code" in r ? r.code : null });
    }
  }
  return tally;
}
