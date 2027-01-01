// The dashboard's logic, as plain functions so it can be unit-tested without a database:
// tabs, the four figures (A21, pulled forward from Phase 4), the role-aware
// "Waiting on you" strip, and each row's context line and quick action.
// The page loads the rows (lib/proposal/dashboard-data.ts) and passes them in here.
import { DEFAULT_TIME_ZONE } from "@/lib/time-zone";
import type { ProposalStatus } from "@/lib/status";

export type DashProposal = {
  id: string;
  company_name: string;
  client_name: string;
  status: ProposalStatus;
  created_by: string;
  created_at: string;
  updated_at: string;
  status_changed_at: string;
  approved_at: string | null;
  approved_by: string | null;
  sent_at: string | null;
  first_viewed_at: string | null;
  view_count: number;
};

export type Person = { name: string; role: "salesperson" | "approver" | "admin" };

/** Facts from other tables, keyed by proposal id. */
export type DashFacts = {
  /** [Needs input] markers across the proposal's sections. */
  gaps: Map<string, number>;
  /** The latest approver comment ("Request changes"), with its author. */
  lastComment: Map<string, { at: string; authorId: string }>;
  /** The latest "submitted for approval" event. */
  lastSubmittedAt: Map<string, string>;
  /** The last delivery attempt ended "uncertain" (E39). */
  uncertain: Set<string>;
  people: Map<string, Person>;
};

export type Viewer = { id: string; role: "salesperson" | "approver" | "admin" };

export const ROLE_WORD: Record<Person["role"], string> = { salesperson: "Salesperson", approver: "Approver", admin: "Admin" };

// ---------------------------------------------------------------- time

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "Just now", "12 min ago", "3 h ago", "Yesterday", "4 days ago", then "12 Dec". */
export function relativeTime(iso: string, now: Date, timeZone: string = DEFAULT_TIME_ZONE): string {
  const then = new Date(iso);
  const ms = now.getTime() - then.getTime();
  if (Number.isNaN(ms)) return "";
  if (ms < MINUTE) return "Just now";
  if (ms < HOUR) return `${Math.floor(ms / MINUTE)} min ago`;
  if (ms < DAY) return `${Math.floor(ms / HOUR)} h ago`;
  if (ms < 2 * DAY) return "Yesterday";
  if (ms < 7 * DAY) return `${Math.floor(ms / DAY)} days ago`;
  return then.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone });
}

/** A wait or a duration in words: "under a minute", "41 minutes", "3 hours", "2 days". */
export function durationWords(ms: number): string {
  if (!(ms >= MINUTE)) return "under a minute";
  if (ms < HOUR) {
    const m = Math.floor(ms / MINUTE);
    return `${m} ${m === 1 ? "minute" : "minutes"}`;
  }
  if (ms < 2 * DAY) {
    const h = Math.floor(ms / HOUR);
    return `${h} ${h === 1 ? "hour" : "hours"}`;
  }
  return `${Math.floor(ms / DAY)} days`;
}

/** A duration as a figure: the number and its unit ("41", "min"), picking the unit that reads best. */
export function durationFigure(ms: number): { value: number; unit: string } {
  if (ms < HOUR) return { value: Math.max(1, Math.round(ms / MINUTE)), unit: "min" };
  if (ms < 2 * DAY) return { value: Math.round(ms / HOUR), unit: ms < 1.5 * HOUR ? "hour" : "hours" };
  return { value: Math.round(ms / DAY), unit: "days" };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// ---------------------------------------------------------------- state

/** In review after an approver asked for changes, and not resubmitted since. */
export function hasChangesRequested(p: Pick<DashProposal, "id" | "status">, facts: Pick<DashFacts, "lastComment" | "lastSubmittedAt">): boolean {
  if (p.status !== "in_review") return false;
  const comment = facts.lastComment.get(p.id);
  if (!comment) return false;
  const submitted = facts.lastSubmittedAt.get(p.id);
  return !submitted || comment.at > submitted;
}

// ---------------------------------------------------------------- tabs

export const TABS = [
  { key: "all", label: "All", statuses: null },
  { key: "drafting", label: "Drafting", statuses: ["draft", "generating", "generation_failed", "in_review"] },
  // `short` is the label on phone widths, so all five tabs fit without sideways scrolling.
  { key: "awaiting", label: "Awaiting approval", short: "Awaiting", statuses: ["pending_approval"] },
  { key: "approved", label: "Approved", statuses: ["approved", "sending", "send_failed"] },
  { key: "sent", label: "Sent", statuses: ["sent"] },
] as const satisfies readonly { key: string; label: string; short?: string; statuses: readonly ProposalStatus[] | null }[];

export type TabKey = (typeof TABS)[number]["key"];

export function parseTab(value: unknown): TabKey {
  return TABS.some((t) => t.key === value) ? (value as TabKey) : "all";
}

function inTab(status: ProposalStatus, tab: TabKey): boolean {
  const statuses = TABS.find((t) => t.key === tab)?.statuses;
  return statuses === null || statuses === undefined ? true : (statuses as readonly string[]).includes(status);
}

export function tabCounts(rows: DashProposal[]): Record<TabKey, number> {
  const counts = Object.fromEntries(TABS.map((t) => [t.key, 0])) as Record<TabKey, number>;
  for (const r of rows) for (const t of TABS) if (inTab(r.status, t.key)) counts[t.key]++;
  return counts;
}

/** Search is trimmed, case-insensitive, and matches the company or the client's name. Capped at 100 characters. */
export function normaliseQuery(q: unknown): string {
  return typeof q === "string" ? q.trim().slice(0, 100) : "";
}

export function filterRows(rows: DashProposal[], tab: TabKey, query: string): DashProposal[] {
  const q = query.toLocaleLowerCase("en-GB");
  return rows.filter(
    (r) => inTab(r.status, tab) && (!q || r.company_name.toLocaleLowerCase("en-GB").includes(q) || r.client_name.toLocaleLowerCase("en-GB").includes(q)),
  );
}

// ---------------------------------------------------------------- figures

export type Figure = { value: number | null; unit?: string; detail: string };
export type Figures = { openDrafts: Figure; awaiting: Figure; sentWeek: Figure; intakeToSent: Figure };

const DRAFTING: ProposalStatus[] = ["draft", "generating", "generation_failed", "in_review"];

export function figures(rows: DashProposal[], facts: Pick<DashFacts, "gaps">, now: Date): Figures {
  const drafting = rows.filter((r) => DRAFTING.includes(r.status));
  const withGaps = drafting.filter((r) => (facts.gaps.get(r.id) ?? 0) > 0).length;

  const waiting = rows.filter((r) => r.status === "pending_approval");
  const oldest = waiting.reduce<number | null>((min, r) => {
    const t = new Date(r.status_changed_at).getTime();
    return min === null || t < min ? t : min;
  }, null);

  const weekAgo = now.getTime() - 7 * DAY;
  const sentWeek = rows.filter((r) => r.status === "sent" && r.sent_at && new Date(r.sent_at).getTime() >= weekAgo);
  const opened = sentWeek.filter((r) => r.first_viewed_at).length;

  const durations = sentWeek.map((r) => new Date(r.sent_at!).getTime() - new Date(r.created_at).getTime()).filter((ms) => ms >= 0);
  const avg = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null;
  const avgFigure = avg === null ? null : durationFigure(avg);

  return {
    openDrafts: {
      value: drafting.length,
      detail: drafting.length === 0 ? "Nothing in progress" : withGaps === 0 ? "No gaps left to fill" : `${withGaps} with gaps to fill`,
    },
    awaiting: {
      value: waiting.length,
      detail: oldest === null ? "Nothing waiting" : `Oldest waiting ${durationWords(now.getTime() - oldest)}`,
    },
    sentWeek: {
      value: sentWeek.length,
      detail: sentWeek.length === 0 ? "Nothing sent in 7 days" : opened === 0 ? "Not opened yet" : `${opened} opened by the client`,
    },
    intakeToSent: {
      value: avgFigure?.value ?? null,
      unit: avgFigure?.unit,
      detail: avg === null ? "Shown once a proposal is sent" : `Average over ${plural(durations.length, "proposal", "proposals")}, last 7 days`,
    },
  };
}

// ---------------------------------------------------------------- the "Waiting on you" strip

export type WaitingKind = "approve" | "send_failed" | "changes" | "send" | "generation_failed" | "gaps" | "submit";

export type WaitingItem = {
  kind: WaitingKind;
  proposalId: string;
  title: string;
  detail: string;
  actionLabel: string;
};

/** Everything waiting on this person, most urgent first. The strip shows the first and counts the rest. */
export function waitingFor(rows: DashProposal[], facts: DashFacts, viewer: Viewer, now: Date): WaitingItem[] {
  const who = (id: string | null) => {
    const p = id ? facts.people.get(id) : undefined;
    return p ? `${p.name} (${ROLE_WORD[p.role]})` : "a colleague";
  };
  const items: { rank: number; at: number; item: WaitingItem }[] = [];
  const push = (rank: number, at: string, item: WaitingItem) => items.push({ rank, at: new Date(at).getTime(), item });

  for (const r of rows) {
    const mine = r.created_by === viewer.id;
    const gaps = facts.gaps.get(r.id) ?? 0;

    if (r.status === "pending_approval" && viewer.role === "approver" && !mine) {
      const resubmitted = facts.lastComment.has(r.id);
      push(0, r.status_changed_at, {
        kind: "approve",
        proposalId: r.id,
        title: `${r.company_name} is ready for approval`,
        detail: `No gaps. ${resubmitted ? "Resubmitted" : "Submitted"} by ${who(r.created_by)} ${relativeTime(r.status_changed_at, now).toLowerCase()}.`,
        actionLabel: "Review and approve",
      });
      continue;
    }
    if (!mine) continue;

    if (r.status === "send_failed") {
      const unsure = facts.uncertain.has(r.id);
      push(1, r.status_changed_at, {
        kind: "send_failed",
        proposalId: r.id,
        title: `${r.company_name} was not sent`,
        detail: unsure ? "The last attempt may have gone through. Check the Sent folder before you retry." : "The email did not go out. The reason is on the proposal; retry when ready.",
        actionLabel: "Open and retry",
      });
    } else if (r.status === "in_review" && hasChangesRequested(r, facts)) {
      const c = facts.lastComment.get(r.id)!;
      const name = facts.people.get(c.authorId)?.name ?? "An approver";
      push(2, c.at, {
        kind: "changes",
        proposalId: r.id,
        title: `${name} requested changes on ${r.company_name}`,
        detail: `${relativeTime(c.at, now)}. Read the comment, edit the sections, then resubmit.`,
        actionLabel: "Make the changes",
      });
    } else if (r.status === "approved") {
      push(3, r.approved_at ?? r.status_changed_at, {
        kind: "send",
        proposalId: r.id,
        title: `${r.company_name} is approved, send it`,
        detail: `Approved by ${who(r.approved_by)} ${relativeTime(r.approved_at ?? r.status_changed_at, now).toLowerCase()}.`,
        actionLabel: "Send to client",
      });
    } else if (r.status === "generation_failed") {
      push(4, r.status_changed_at, {
        kind: "generation_failed",
        proposalId: r.id,
        title: `The draft for ${r.company_name} could not be generated`,
        detail: "Nothing was lost. The reason is on the proposal; retry when ready.",
        actionLabel: "Open and retry",
      });
    } else if (r.status === "in_review" && gaps > 0) {
      push(5, r.updated_at, {
        kind: "gaps",
        proposalId: r.id,
        title: `${r.company_name} has ${plural(gaps, "gap", "gaps")} to fill`,
        detail: "Replace each [Needs input] marker with the real fact, then submit it for approval.",
        actionLabel: "Fill the gaps",
      });
    } else if (r.status === "in_review") {
      push(6, r.updated_at, {
        kind: "submit",
        proposalId: r.id,
        title: `${r.company_name} is ready to submit`,
        detail: "No gaps left. Read it through once, then submit it for approval.",
        actionLabel: "Review and submit",
      });
    }
  }

  // Most urgent kind first; within a kind, the one waiting longest first.
  return items.sort((a, b) => a.rank - b.rank || a.at - b.at).map((x) => x.item);
}

/** "and 2 more waiting" for the strip, or null. */
export function moreWaiting(items: WaitingItem[]): string | null {
  const extra = items.length - 1;
  return extra > 0 ? `${extra} more after this` : null;
}

/** For the sidebar: proposals waiting for this approver's decision (never their own, A2). */
export function approvalCount(rows: DashProposal[], viewer: Viewer): number {
  if (viewer.role !== "approver") return 0;
  return rows.filter((r) => r.status === "pending_approval" && r.created_by !== viewer.id).length;
}

// ---------------------------------------------------------------- rows

export type RowView = { detail: string; attention: boolean; quick: string; changesRequested: boolean };

export function rowView(r: DashProposal, facts: DashFacts, viewer: Viewer, now: Date): RowView {
  const mine = r.created_by === viewer.id;
  const gaps = facts.gaps.get(r.id) ?? 0;
  const changes = hasChangesRequested(r, facts);
  let detail = "";
  let attention = false;

  switch (r.status) {
    case "draft":
      detail = "Not generated yet";
      break;
    case "generating":
      detail = `Writing the draft, started ${relativeTime(r.status_changed_at, now).toLowerCase()}`;
      break;
    case "generation_failed":
      detail = "Generation failed, retry ready";
      attention = mine;
      break;
    case "in_review":
      if (gaps > 0) {
        detail = `${plural(gaps, "gap", "gaps")} to fill`;
        attention = true;
      } else detail = changes ? "Ready to resubmit" : "Ready to submit";
      break;
    case "pending_approval":
      detail = facts.lastComment.has(r.id) ? "Resubmitted after changes" : `Submitted ${relativeTime(r.status_changed_at, now).toLowerCase()}`;
      break;
    case "approved":
      detail = "Ready to send";
      break;
    case "sending":
      detail = "Sending now";
      break;
    case "send_failed":
      detail = facts.uncertain.has(r.id) ? "May have been sent, check first" : "Not sent, retry ready";
      attention = true;
      break;
    case "sent":
      detail = r.first_viewed_at ? `Opened ${relativeTime(r.first_viewed_at, now).toLowerCase()}${r.view_count > 1 ? `, ${r.view_count} views` : ""}` : "Not opened yet";
      break;
  }

  let quick = "Open";
  if (r.status === "pending_approval" && viewer.role === "approver" && !mine) quick = "Review";
  else if ((r.status === "approved" || r.status === "send_failed") && (mine || viewer.role === "approver")) quick = r.status === "send_failed" ? "Retry" : "Send";
  else if (r.status === "in_review" && mine) quick = gaps > 0 ? "Fill gaps" : changes ? "Resubmit" : "Submit";
  else if (r.status === "generation_failed" && mine) quick = "Retry";
  else if (r.status === "sent") quick = "View";

  return { detail, attention, quick, changesRequested: changes };
}

/** "Good morning", "Good afternoon" or "Good evening", by the hour in the viewer's time zone. */
export function greeting(now: Date, timeZone: string = DEFAULT_TIME_ZONE): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).format(now));
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}
