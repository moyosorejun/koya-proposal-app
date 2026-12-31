// Who may do what, in which status. Pure functions, so the same rules drive the buttons
// (with their "why not" reasons, 08) and the server checks (which never trust the button).
import type { ProposalStatus } from "@/lib/status";

export type Actor = { id: string; role: "salesperson" | "approver" };
export type ProposalFacts = { status: ProposalStatus; createdBy: string };

/** null = allowed; a string = the reason it is not (shown next to the disabled button). */
export type Verdict = string | null;

const isOwner = (a: Actor, p: ProposalFacts) => a.id === p.createdBy;

export const EDITABLE_STATUSES: ProposalStatus[] = ["in_review", "pending_approval", "approved", "send_failed"];

export function canGenerate(a: Actor, p: ProposalFacts): Verdict {
  if (!isOwner(a, p) && a.role !== "approver") return "Only the owner or an approver can generate this proposal.";
  if (p.status === "generating") return "A draft is already being generated. Wait for it to finish.";
  if (p.status !== "draft" && p.status !== "generation_failed") return "This proposal already has a draft.";
  return null;
}

export function canEdit(a: Actor, p: ProposalFacts): Verdict {
  if (!isOwner(a, p) && a.role !== "approver") return "Only the owner or an approver can edit this proposal.";
  if (p.status === "sent") return "This proposal has been sent and can no longer change.";
  if (p.status === "sending") return "Sending is in progress. Wait for it to finish.";
  if (p.status === "generating") return "Wait for the draft to finish generating.";
  if (!EDITABLE_STATUSES.includes(p.status)) return "Generate the draft first.";
  return null;
}

export function canSubmit(a: Actor, p: ProposalFacts, needsInputCount: number, unansweredChanges = false): Verdict {
  if (!isOwner(a, p)) return "Only the salesperson who owns this proposal can submit it.";
  if (p.status === "pending_approval") return "Already waiting for an approver.";
  if (p.status !== "in_review") return "Only a proposal in review can be submitted.";
  if (needsInputCount > 0) {
    return `Fill ${needsInputCount} ${needsInputCount === 1 ? "gap" : "gaps"} marked [Needs input] first.`;
  }
  if (unansweredChanges) return "Edit the proposal to answer the approver's comment, then resubmit.";
  return null;
}

/**
 * True when an approver asked for changes and no section has changed since. Comments are only
 * written by "Request changes", so the latest comment being newer than every section edit means
 * resubmitting now would send back the very text that was rejected.
 */
export function changesUnanswered(lastCommentAt: string | null | undefined, sectionUpdatedAt: string[]): boolean {
  if (!lastCommentAt) return false;
  const comment = Date.parse(lastCommentAt);
  if (Number.isNaN(comment)) return false;
  return sectionUpdatedAt.every((t) => !(Date.parse(t) > comment));
}

export function canApprove(a: Actor, p: ProposalFacts): Verdict {
  if (a.role !== "approver") return "Only an approver can approve.";
  if (isOwner(a, p)) return "You created this proposal, so another approver must approve it.";
  if (p.status !== "pending_approval") return "Only a proposal waiting for approval can be approved.";
  return null;
}

export function canRequestChanges(a: Actor, p: ProposalFacts): Verdict {
  if (a.role !== "approver") return "Only an approver can request changes.";
  if (isOwner(a, p)) return "You created this proposal, so another approver must review it.";
  if (p.status !== "pending_approval") return "Only a proposal waiting for approval can be sent back.";
  return null;
}

/** D1 / CLAUDE.md rule 4: once approved, the owner or an approver may send. */
export function canSend(a: Actor, p: ProposalFacts): Verdict {
  if (!isOwner(a, p) && a.role !== "approver") return "Only the owner or an approver can send this proposal.";
  if (p.status === "sent") return "Already sent.";
  if (p.status === "sending") return "Sending is in progress.";
  if (p.status !== "approved" && p.status !== "send_failed") return "Send is locked until an approver signs off.";
  return null;
}
