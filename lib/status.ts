// The 9 proposal statuses (same list as the check constraint in the Phase 1 migration)
// and how each one looks, from the status chip table in docs/08-ui-ux.md.
import type { ChipTone } from "@/lib/ui/tokens";

export const PROPOSAL_STATUSES = [
  "draft",
  "generating",
  "generation_failed",
  "in_review",
  "pending_approval",
  "approved",
  "sending",
  "send_failed",
  "sent",
] as const;

export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const STATUS_DISPLAY: Record<ProposalStatus, { label: string; tone: ChipTone; pulse: boolean }> = {
  draft: { label: "Draft", tone: "neutral", pulse: false },
  generating: { label: "Generating", tone: "info", pulse: true },
  generation_failed: { label: "Generation failed", tone: "bad", pulse: false },
  in_review: { label: "In review", tone: "info", pulse: false },
  pending_approval: { label: "Awaiting approval", tone: "attention", pulse: false },
  approved: { label: "Approved", tone: "approved", pulse: false },
  sending: { label: "Sending", tone: "info", pulse: true },
  send_failed: { label: "Send failed", tone: "bad", pulse: false },
  sent: { label: "Sent", tone: "success", pulse: false },
};

export function isProposalStatus(value: unknown): value is ProposalStatus {
  return typeof value === "string" && (PROPOSAL_STATUSES as readonly string[]).includes(value);
}

/**
 * The journey rail (08 signature 2): Draft, In review, Awaiting approval, Sent.
 * Returns, for each of the 4 steps, whether it is done, failed or not reached.
 */
export type RailStep = "done" | "failed" | "todo";
export const RAIL_LABELS = ["Draft", "In review", "Awaiting approval", "Sent"] as const;

export function railSteps(status: ProposalStatus): RailStep[] {
  switch (status) {
    case "draft":
    case "generating":
      return ["done", "todo", "todo", "todo"];
    case "generation_failed":
      return ["done", "failed", "todo", "todo"];
    case "in_review":
      return ["done", "done", "todo", "todo"];
    case "pending_approval":
      return ["done", "done", "done", "todo"];
    case "approved":
    case "sending":
      return ["done", "done", "done", "todo"];
    case "send_failed":
      return ["done", "done", "done", "failed"];
    case "sent":
      return ["done", "done", "done", "done"];
  }
}
