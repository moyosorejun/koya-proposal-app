import { describe, expect, it } from "vitest";
import { PROPOSAL_STATUSES, type ProposalStatus } from "@/lib/status";
import {
  approvalCount,
  durationFigure,
  durationWords,
  figures,
  filterRows,
  greeting,
  hasChangesRequested,
  moreWaiting,
  normaliseQuery,
  parseTab,
  relativeTime,
  rowView,
  tabCounts,
  waitingFor,
  type DashFacts,
  type DashProposal,
} from "./dashboard";

const NOW = new Date("2026-12-30T15:00:00Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const JORDAN = "u-jordan";
const ADA = "u-ada";
const MO = "u-mo";

let n = 0;
function row(status: ProposalStatus, over: Partial<DashProposal> = {}): DashProposal {
  n += 1;
  return {
    id: `p${n}`,
    company_name: `Company ${n}`,
    client_name: `Client ${n}`,
    status,
    created_by: JORDAN,
    created_at: ago(2 * HOUR),
    updated_at: ago(30 * MIN),
    status_changed_at: ago(30 * MIN),
    approved_at: null,
    approved_by: null,
    sent_at: null,
    first_viewed_at: null,
    view_count: 0,
    ...over,
  };
}

function facts(over: Partial<DashFacts> = {}): DashFacts {
  return {
    gaps: new Map(),
    lastComment: new Map(),
    lastSubmittedAt: new Map(),
    uncertain: new Set(),
    people: new Map([
      [JORDAN, { name: "Jordan Ellis", role: "salesperson" }],
      [ADA, { name: "Ada Okoye", role: "approver" }],
      [MO, { name: "Mo Junaid", role: "salesperson" }],
    ]),
    ...over,
  };
}

const jordan = { id: JORDAN, role: "salesperson" as const };
const ada = { id: ADA, role: "approver" as const };

describe("relativeTime and durations", () => {
  it.each([
    [10_000, "Just now"],
    [12 * MIN, "12 min ago"],
    [3 * HOUR, "3 h ago"],
    [30 * HOUR, "Yesterday"],
    [4 * DAY, "4 days ago"],
  ])("%i ms ago reads %s", (ms, text) => {
    expect(relativeTime(ago(ms), NOW)).toBe(text);
  });

  it("older than a week shows the date", () => {
    expect(relativeTime("2026-12-12T10:00:00Z", NOW)).toBe("12 Dec");
  });

  it("a broken timestamp gives an empty string, never 'NaN'", () => {
    expect(relativeTime("not a date", NOW)).toBe("");
  });

  it("durations read naturally", () => {
    expect(durationWords(20_000)).toBe("under a minute");
    expect(durationWords(MIN)).toBe("1 minute");
    expect(durationWords(41 * MIN)).toBe("41 minutes");
    expect(durationWords(3 * HOUR)).toBe("3 hours");
    expect(durationWords(5 * DAY)).toBe("5 days");
    expect(durationWords(Number.NaN)).toBe("under a minute");
  });

  it("duration figures pick a sensible unit and never show 0", () => {
    expect(durationFigure(10_000)).toEqual({ value: 1, unit: "min" });
    expect(durationFigure(41 * MIN)).toEqual({ value: 41, unit: "min" });
    expect(durationFigure(HOUR + 5 * MIN)).toEqual({ value: 1, unit: "hour" });
    expect(durationFigure(5 * HOUR)).toEqual({ value: 5, unit: "hours" });
    expect(durationFigure(3 * DAY)).toEqual({ value: 3, unit: "days" });
  });
});

describe("hasChangesRequested", () => {
  it("is true after a comment that came after the last submit", () => {
    const p = row("in_review");
    const f = facts({ lastComment: new Map([[p.id, { at: ago(HOUR), authorId: ADA }]]), lastSubmittedAt: new Map([[p.id, ago(2 * HOUR)]]) });
    expect(hasChangesRequested(p, f)).toBe(true);
  });

  it("is false once resubmitted, even if the proposal later returns to review (approval cleared by an edit)", () => {
    const p = row("in_review");
    const f = facts({ lastComment: new Map([[p.id, { at: ago(2 * HOUR), authorId: ADA }]]), lastSubmittedAt: new Map([[p.id, ago(HOUR)]]) });
    expect(hasChangesRequested(p, f)).toBe(false);
  });

  it("is false with no comment, and false in any status other than in review", () => {
    expect(hasChangesRequested(row("in_review"), facts())).toBe(false);
    const p = row("pending_approval");
    expect(hasChangesRequested(p, facts({ lastComment: new Map([[p.id, { at: ago(MIN), authorId: ADA }]]) }))).toBe(false);
  });
});

describe("tabs and search", () => {
  const rows = PROPOSAL_STATUSES.map((s) => row(s));

  it("every status lands in exactly one tab besides All", () => {
    const counts = tabCounts(rows);
    expect(counts.all).toBe(9);
    expect(counts.drafting + counts.awaiting + counts.approved + counts.sent).toBe(9);
    expect(counts).toMatchObject({ drafting: 4, awaiting: 1, approved: 3, sent: 1 });
  });

  it("an unknown tab falls back to All", () => {
    expect(parseTab("awaiting")).toBe("awaiting");
    expect(parseTab("<script>")).toBe("all");
    expect(parseTab(undefined)).toBe("all");
    expect(parseTab(["sent"])).toBe("all");
  });

  it("search matches company or client, ignores case and spaces, and is capped", () => {
    const a = row("sent", { company_name: "Lumen Health", client_name: "Amara Okafor" });
    const b = row("sent", { company_name: "Orbit Clinics", client_name: "Funke Bello" });
    expect(filterRows([a, b], "all", normaliseQuery("  lumen "))).toEqual([a]);
    expect(filterRows([a, b], "all", normaliseQuery("BELLO"))).toEqual([b]);
    expect(filterRows([a, b], "drafting", "")).toEqual([]);
    expect(normaliseQuery("x".repeat(500))).toHaveLength(100);
    expect(normaliseQuery(42)).toBe("");
  });

  it("search treats special characters as plain text", () => {
    const a = row("sent", { company_name: "100% Talent (UK)" });
    expect(filterRows([a], "all", "100% talent (")).toEqual([a]);
    expect(filterRows([a], "all", ".*")).toEqual([]);
  });
});

describe("figures", () => {
  it("counts open drafts and how many have gaps", () => {
    const a = row("in_review");
    const b = row("in_review");
    const c = row("draft");
    const f = figures([a, b, c, row("sent", { sent_at: ago(HOUR) })], { gaps: new Map([[a.id, 2]]) }, NOW);
    expect(f.openDrafts).toEqual({ value: 3, detail: "1 with gaps to fill" });
  });

  it("shows the oldest wait for approval", () => {
    const f = figures([row("pending_approval", { status_changed_at: ago(3 * HOUR) }), row("pending_approval", { status_changed_at: ago(HOUR) })], { gaps: new Map() }, NOW);
    expect(f.awaiting).toEqual({ value: 2, detail: "Oldest waiting 3 hours" });
  });

  it("counts proposals sent in the last 7 days, opens, and the average intake-to-sent time", () => {
    const rows = [
      row("sent", { created_at: ago(2 * HOUR), sent_at: ago(HOUR + 20 * MIN), first_viewed_at: ago(HOUR) }), // 40 min
      row("sent", { created_at: ago(3 * HOUR), sent_at: ago(3 * HOUR - 42 * MIN) }), // 42 min
      row("sent", { created_at: ago(20 * DAY), sent_at: ago(10 * DAY) }), // older than a week: ignored
    ];
    const f = figures(rows, { gaps: new Map() }, NOW);
    expect(f.sentWeek).toEqual({ value: 2, detail: "1 opened by the client" });
    expect(f.intakeToSent).toEqual({ value: 41, unit: "min", detail: "Average over 2 proposals, last 7 days" });
  });

  it("an empty team gets honest empty figures, never NaN", () => {
    const f = figures([], { gaps: new Map() }, NOW);
    expect(f.openDrafts.detail).toBe("Nothing in progress");
    expect(f.awaiting).toEqual({ value: 0, detail: "Nothing waiting" });
    expect(f.sentWeek).toEqual({ value: 0, detail: "Nothing sent in 7 days" });
    expect(f.intakeToSent.value).toBeNull();
    expect(JSON.stringify(f)).not.toContain("NaN");
  });
});

describe("waitingFor (the 'Waiting on you' strip)", () => {
  it("an approver sees proposals ready for approval, oldest first, never their own", () => {
    const newer = row("pending_approval", { status_changed_at: ago(10 * MIN) });
    const older = row("pending_approval", { status_changed_at: ago(3 * HOUR), company_name: "Koya Operations" });
    const own = row("pending_approval", { created_by: ADA });
    const items = waitingFor([newer, older, own], facts(), ada, NOW);
    expect(items.map((i) => i.proposalId)).toEqual([older.id, newer.id]);
    expect(items[0].title).toBe("Koya Operations is ready for approval");
    expect(items[0].detail).toBe("No gaps. Submitted by Jordan Ellis (Salesperson) 3 h ago.");
    expect(items[0].actionLabel).toBe("Review and approve");
  });

  it("says Resubmitted when the proposal went through a round of changes", () => {
    const p = row("pending_approval", { status_changed_at: ago(12 * MIN) });
    const items = waitingFor([p], facts({ lastComment: new Map([[p.id, { at: ago(HOUR), authorId: ADA }]]) }), ada, NOW);
    expect(items[0].detail).toBe("No gaps. Resubmitted by Jordan Ellis (Salesperson) 12 min ago.");
  });

  it("a salesperson never sees approvals, only their own work, most urgent first", () => {
    const failed = row("send_failed");
    const changes = row("in_review", { company_name: "Northwind Logistics" });
    const approved = row("approved", { approved_by: ADA, approved_at: ago(HOUR) });
    const gaps = row("in_review");
    const ready = row("in_review");
    const genFailed = row("generation_failed");
    const someoneElses = row("approved", { created_by: MO });
    const waiting = row("pending_approval");
    const f = facts({
      gaps: new Map([[gaps.id, 2]]),
      lastComment: new Map([[changes.id, { at: ago(2 * HOUR), authorId: ADA }]]),
    });
    const items = waitingFor([ready, gaps, genFailed, approved, changes, failed, someoneElses, waiting], f, jordan, NOW);
    expect(items.map((i) => i.kind)).toEqual(["send_failed", "changes", "send", "generation_failed", "gaps", "submit"]);
    expect(items[1].title).toBe("Ada Okoye requested changes on Northwind Logistics");
    expect(items[2].detail).toBe("Approved by Ada Okoye (Approver) 1 h ago.");
    expect(items[4].title).toContain("2 gaps to fill");
    expect(moreWaiting(items)).toBe("5 more after this");
  });

  it("warns before a retry when the last send is uncertain (E39)", () => {
    const p = row("send_failed");
    const [item] = waitingFor([p], facts({ uncertain: new Set([p.id]) }), jordan, NOW);
    expect(item.detail).toContain("may have gone through");
  });

  it("an approver who owns proposals also sees their own work, after approvals", () => {
    const toApprove = row("pending_approval");
    const ownApproved = row("approved", { created_by: ADA, approved_by: MO, approved_at: ago(MIN) });
    const items = waitingFor([ownApproved, toApprove], facts(), ada, NOW);
    expect(items.map((i) => i.kind)).toEqual(["approve", "send"]);
  });

  it("nothing waiting means no strip", () => {
    const items = waitingFor([row("sent"), row("pending_approval"), row("generating")], facts(), jordan, NOW);
    expect(items).toEqual([]);
    expect(moreWaiting(items)).toBeNull();
  });

  it("a missing profile still reads naturally", () => {
    const p = row("pending_approval", { created_by: "u-gone" });
    expect(waitingFor([p], facts(), ada, NOW)[0].detail).toContain("Submitted by a colleague");
  });
});

describe("approvalCount (sidebar)", () => {
  it("counts proposals waiting for this approver, never their own, and is 0 for salespeople", () => {
    const rows = [row("pending_approval"), row("pending_approval", { created_by: ADA }), row("approved")];
    expect(approvalCount(rows, ada)).toBe(1);
    expect(approvalCount(rows, jordan)).toBe(0);
  });
});

describe("rowView", () => {
  it("every status has a context line and a quick action", () => {
    for (const s of PROPOSAL_STATUSES) {
      const v = rowView(row(s), facts(), jordan, NOW);
      expect(v.detail.length, s).toBeGreaterThan(0);
      expect(v.quick.length, s).toBeGreaterThan(0);
    }
  });

  it("gaps are shown in amber with a count", () => {
    const p = row("in_review");
    expect(rowView(p, facts({ gaps: new Map([[p.id, 1]]) }), jordan, NOW)).toMatchObject({ detail: "1 gap to fill", attention: true, quick: "Fill gaps" });
  });

  it("the quick action depends on who is looking", () => {
    const waiting = row("pending_approval");
    expect(rowView(waiting, facts(), ada, NOW).quick).toBe("Review");
    expect(rowView(waiting, facts(), jordan, NOW).quick).toBe("Open");
    const own = row("pending_approval", { created_by: ADA });
    expect(rowView(own, facts(), ada, NOW).quick).toBe("Open"); // A2: never approve your own
    const approved = row("approved");
    expect(rowView(approved, facts(), jordan, NOW).quick).toBe("Send");
    expect(rowView(approved, facts(), { id: MO, role: "salesperson" }, NOW).quick).toBe("Open");
    expect(rowView(row("send_failed"), facts(), ada, NOW).quick).toBe("Retry");
  });

  it("a sent row says whether the client opened it", () => {
    expect(rowView(row("sent"), facts(), jordan, NOW).detail).toBe("Not opened yet");
    expect(rowView(row("sent", { first_viewed_at: ago(2 * HOUR), view_count: 3 }), facts(), jordan, NOW).detail).toBe("Opened 2 h ago, 3 views");
  });

  it("an uncertain send failure says to check first", () => {
    const p = row("send_failed");
    expect(rowView(p, facts({ uncertain: new Set([p.id]) }), jordan, NOW).detail).toBe("May have been sent, check first");
  });

  it("in review after changes, with no gaps left, reads Resubmit", () => {
    const p = row("in_review");
    const v = rowView(p, facts({ lastComment: new Map([[p.id, { at: ago(MIN), authorId: ADA }]]) }), jordan, NOW);
    expect(v).toMatchObject({ detail: "Ready to resubmit", quick: "Resubmit", changesRequested: true });
  });
});

describe("greeting", () => {
  it("uses London time, including summer time", () => {
    expect(greeting(new Date("2026-12-30T09:00:00Z"))).toBe("Good morning");
    expect(greeting(new Date("2026-12-30T15:00:00Z"))).toBe("Good afternoon");
    expect(greeting(new Date("2026-12-30T19:00:00Z"))).toBe("Good evening");
    expect(greeting(new Date("2026-07-01T11:30:00Z"))).toBe("Good afternoon"); // 12:30 BST
  });
});
