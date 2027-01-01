// The editor page's logic as plain functions, unit-tested without a database:
// "changed since your comment", the role line, the next-step note and the progress list.
import { parseMarkdown, type Inline } from "@/lib/markdown";
import type { ProposalStatus } from "@/lib/status";

// ---------------------------------------------------------------- "changed since your comment"

/** The plain text of a run of inlines, with spacing normalised, for comparing versions. */
export function unitText(inlines: Inline[]): string {
  return inlines
    .map((i) => i.text)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/** Every paragraph, heading and list item of a section body, as normalised text. */
export function markdownUnits(source: string): string[] {
  const out: string[] = [];
  for (const b of parseMarkdown(source)) {
    if (b.type === "list") for (const item of b.items) out.push(unitText(item));
    else out.push(unitText(b.inlines));
  }
  return out.filter(Boolean);
}

/**
 * The paragraphs and list items of `current` that are new or reworded compared with `previous`.
 * Unchanged text is not returned, so only what the salesperson actually changed is highlighted.
 */
export function changedUnits(previous: string, current: string): Set<string> {
  const before = new Set(markdownUnits(previous));
  return new Set(markdownUnits(current).filter((u) => !before.has(u)));
}

/** A changed paragraph or list item, with which of its words are new. `words: null` = highlight all of it. */
export type UnitChange = { text: string; words: boolean[] | null };

const MAX_DIFF_WORDS = 600;
export const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean);

/** Longest common subsequence of two word lists: for each word of `b`, whether it is kept from `a`. */
function keptWords(a: string[], b: string[]): { kept: boolean[]; common: number } {
  const n = a.length;
  const m = b.length;
  const table: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const kept = new Array<boolean>(m).fill(false);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      kept[j] = true;
      i++;
      j++;
    } else if (table[i + 1][j] >= table[i][j + 1]) i++;
    else j++;
  }
  return { kept, common: table[0][0] };
}

/**
 * Like changedUnits, but word by word: each changed paragraph is compared with the most similar
 * paragraph of the earlier text, and only its new or reworded words are marked. A paragraph that is
 * new, very different, or only had words removed is highlighted whole, so no change goes unseen.
 */
export function changedUnitDetails(previous: string, current: string): UnitChange[] {
  const beforeUnits = markdownUnits(previous);
  const before = new Set(beforeUnits);
  const nowUnits = new Set(markdownUnits(current));
  const candidates = beforeUnits.filter((u) => !nowUnits.has(u)).map((u) => wordsOf(u));
  return [...nowUnits]
    .filter((u) => !before.has(u))
    .map((text) => {
      const words = wordsOf(text);
      if (words.length === 0 || words.length > MAX_DIFF_WORDS) return { text, words: null };
      let best: { kept: boolean[]; score: number } | null = null;
      for (const c of candidates) {
        if (c.length === 0 || c.length > MAX_DIFF_WORDS) continue;
        const { kept, common } = keptWords(c, words);
        const score = common / Math.max(c.length, words.length);
        if (!best || score > best.score) best = { kept, score };
      }
      if (!best || best.score < 0.5) return { text, words: null };
      const added = best.kept.map((k) => !k);
      return { text, words: added.some(Boolean) ? added : null };
    });
}

export type VersionRow ={ section_id: string; version: number; created_at: string; content: string };

export type SectionChange = { changed: boolean; previous: string | null };

/**
 * For each section, whether it changed after the approver's latest comment, and the
 * text it had at that moment (the latest version saved before the comment).
 * A section with no version before the comment counts as changed, with nothing to compare.
 */
export function changesSince(sectionIds: { id: string; currentVersion: number }[], versions: VersionRow[], commentAt: string | null): Map<string, SectionChange> {
  const out = new Map<string, SectionChange>();
  if (!commentAt) {
    for (const s of sectionIds) out.set(s.id, { changed: false, previous: null });
    return out;
  }
  for (const s of sectionIds) {
    const before = versions
      .filter((v) => v.section_id === s.id && v.created_at <= commentAt)
      .sort((a, b) => b.version - a.version)[0];
    if (!before) out.set(s.id, { changed: s.currentVersion > 0, previous: null });
    else out.set(s.id, { changed: s.currentVersion > before.version, previous: before.content });
  }
  return out;
}

/** Show "changed since" only while the comment is the live question: in review after changes, or resubmitted and waiting. */
export function showChangesSince(status: ProposalStatus, hasComment: boolean): boolean {
  return hasComment && (status === "in_review" || status === "pending_approval");
}

// ---------------------------------------------------------------- who is looking

export type ViewerFacts = { role: "salesperson" | "approver" | "admin"; isOwner: boolean; status: ProposalStatus };

/** "Reviewing as", "Editing as" or "Viewing as", so nobody wonders what they can do here. */
export function roleVerb({ role, isOwner, status }: ViewerFacts): "Reviewing as" | "Editing as" | "Viewing as" {
  if (status === "pending_approval" && role === "approver" && !isOwner) return "Reviewing as";
  const editable = status === "in_review" || status === "pending_approval" || status === "approved" || status === "send_failed" || status === "draft" || status === "generation_failed";
  if (editable && (isOwner || role === "approver")) return "Editing as";
  return "Viewing as";
}

// ---------------------------------------------------------------- what happens next

export type NextStepInput = ViewerFacts & {
  gaps: number;
  changesRequested: boolean;
  /** The reason the main action is blocked for this person, from lib/proposal/rules.ts. */
  blockedReason: string | null;
};

/** One or two sentences in the rail: where the proposal is and what this person can do. */
export function nextStepNote(i: NextStepInput): string {
  const gapsText = `${i.gaps} ${i.gaps === 1 ? "gap" : "gaps"}`;
  switch (i.status) {
    case "draft":
      return i.blockedReason ?? "Generate the draft. Claude writes all seven sections from the intake in about a minute.";
    case "generating":
      return "Claude is writing the draft. This page updates by itself when it is ready.";
    case "generation_failed":
      return i.blockedReason ?? "The draft could not be generated. Nothing was lost: retry when ready.";
    case "in_review":
      if (!i.isOwner) return i.changesRequested ? "Changes were requested. Waiting for the salesperson to update and resubmit." : "Waiting for the salesperson to finish and submit it.";
      if (i.gaps > 0) return `Fill ${gapsText} marked in amber, then submit it for approval.`;
      return i.changesRequested ? "No gaps left. Check the comment is answered, then resubmit." : "No gaps left. Read it through once, then submit it for approval.";
    case "pending_approval":
      if (i.role === "approver" && !i.isOwner) return "Read the proposal. Approve it, or send it back with a comment.";
      if (i.role === "approver" && i.isOwner) return "You created this proposal, so another approver must approve it.";
      return "Waiting for an approver. Editing now sends it back to review.";
    case "approved":
      return i.blockedReason ?? "Approved. Check the email preview, then send it to the client.";
    case "sending":
      return "Sending now. Do not send again; this page updates when it finishes.";
    case "send_failed":
      return i.blockedReason ?? "The email did not go out. The reason is above. Retry when ready.";
    case "sent":
      return "Sent. The client page and PDF are locked to the approved version.";
  }
}

// ---------------------------------------------------------------- progress list

export type Milestone = { label: string; state: "done" | "now" | "todo" | "failed"; at: string | null };

export type MilestoneInput = {
  status: ProposalStatus;
  createdAt: string;
  /** Latest time of each event type that matters, from proposal_events. */
  firstGeneratedAt: string | null;
  lastSubmittedAt: string | null;
  lastChangesAt: string | null;
  approvedAt: string | null;
  sentAt: string | null;
};

/** Created, Drafted, (Changes requested), Submitted, Approved, Sent: with times, and the current step marked. */
export function milestones(i: MilestoneInput): Milestone[] {
  const s = i.status;
  const drafted = Boolean(i.firstGeneratedAt) && s !== "draft" && s !== "generating" && s !== "generation_failed";
  const submittedNow = s === "pending_approval";
  const approvedNow = s === "approved" || s === "sending" || s === "send_failed" || s === "sent";
  const list: Milestone[] = [
    { label: "Intake saved", state: "done", at: i.createdAt },
    {
      label: "Drafted by Claude",
      state: drafted ? "done" : s === "generation_failed" ? "failed" : "now",
      at: drafted ? i.firstGeneratedAt : null,
    },
  ];
  if (i.lastChangesAt) list.push({ label: "Changes requested", state: "done", at: i.lastChangesAt });
  list.push({
    label: "Submitted for approval",
    state: submittedNow || approvedNow ? "done" : s === "in_review" ? "now" : "todo",
    at: submittedNow || approvedNow ? i.lastSubmittedAt : null,
  });
  list.push({ label: "Approved", state: approvedNow ? "done" : submittedNow ? "now" : "todo", at: approvedNow ? i.approvedAt : null });
  list.push({
    label: "Sent to client",
    state: s === "sent" ? "done" : s === "send_failed" ? "failed" : s === "approved" || s === "sending" ? "now" : "todo",
    at: s === "sent" ? i.sentAt : null,
  });
  return list;
}

/** How long a section revision lock counts as "Claude is revising" (matches LOCK_STALE_MS in the service). */
export const LOCK_WINDOW_MS = 3 * 60 * 1000;

const looseKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Claude's notes from the draft, minus the ones about a [Needs input] gap that has since been answered
 * (side-panel finding, 31 Dec). A note is dropped only when it names a gap that was in an earlier
 * version and is in no current section; warnings that never had a marker always stay.
 */
export function openNotes(notes: string[], pastTexts: string[], currentTexts: string[], markersOf: (t: string) => { what: string }[]): string[] {
  const keys = (texts: string[]) => new Set(texts.flatMap((t) => markersOf(t).map((m) => looseKey(m.what))));
  const past = keys(pastTexts);
  const current = keys(currentTexts);
  return notes.filter((n) => {
    const k = looseKey(n.replace(/^\s*\[?needs input:?\s*/i, "").replace(/\]\s*$/, ""));
    return !(past.has(k) && !current.has(k));
  });
}
