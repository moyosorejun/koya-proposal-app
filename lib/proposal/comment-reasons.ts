// Quick reasons in the "Request changes" dialog. They only start a comment: a reason on its
// own ("Pricing needs a change:") does not tell the salesperson what to fix, so it does not count.
// Used by the dialog and by the server, so both apply the same rule.

export const QUICK_REASONS = ["Pricing needs a change", "Timeline needs a change", "Scope is unclear", "Tone or wording"] as const;

const isReasonOnly = (line: string) => {
  const t = line.trim().replace(/[:.\s]+$/, "");
  return t === "" || QUICK_REASONS.some((r) => r.toLowerCase() === t.toLowerCase());
};

/** True when the comment says something beyond the quick-reason labels. */
export function commentHasSubstance(comment: string): boolean {
  return comment.split("\n").some((line) => !isReasonOnly(line));
}

/** True when this reason already starts a line in the comment. */
export function hasReason(comment: string, reason: string): boolean {
  return comment.split("\n").some((line) => line.trim().toLowerCase().startsWith(`${reason.toLowerCase()}:`));
}

/** Adds "Reason: " on a new line, once. A reason that is already there is left as it is. */
export function addReason(comment: string, reason: string): string {
  if (hasReason(comment, reason)) return comment;
  const base = comment.replace(/\s+$/, "");
  return base ? `${base}\n${reason}: ` : `${reason}: `;
}
