import { describe, expect, it } from "vitest";
import { PROPOSAL_STATUSES } from "@/lib/status";
import { gapMarkers } from "./sections";
import { changedUnitDetails, changedUnits, changesSince, markdownUnits, milestones, nextStepNote, openNotes, roleVerb, showChangesSince } from "./editor-view";

describe("changedUnits (what to highlight after a change request)", () => {
  const before = "Our fee is **18%** of base salary.\n\n- Week 1: kick-off\n- Week 2: sourcing\n\nAll fees exclude VAT.";

  it("highlights only reworded paragraphs and list items", () => {
    const after = "Our fee is **15%** of base salary.\n\n- Week 1: kick-off\n- Week 2: sourcing and screening\n\nAll fees exclude VAT.";
    expect([...changedUnits(before, after)]).toEqual(["Our fee is 15% of base salary.", "Week 2: sourcing and screening"]);
  });

  it("ignores whitespace-only and line-wrapping differences", () => {
    const rewrapped = "Our fee is **18%**\nof base salary.\n\n-  Week 1: kick-off\n- Week 2: sourcing\n\nAll fees   exclude VAT.";
    expect(changedUnits(before, rewrapped).size).toBe(0);
  });

  it("a new paragraph is highlighted; a removed one is simply gone", () => {
    const after = "Our fee is **18%** of base salary.\n\nThis applies once per role.";
    expect([...changedUnits(before, after)]).toEqual(["This applies once per role."]);
  });

  it("units are the plain text, including filled gap markers", () => {
    expect(markdownUnits("Start on [Needs input: start date].")).toEqual(["Start on [Needs input: start date]."]);
    expect(markdownUnits("")).toEqual([]);
  });
});

describe("changesSince", () => {
  const versions = [
    { section_id: "s1", version: 1, created_at: "2026-12-30T10:00:00Z", content: "v1" },
    { section_id: "s1", version: 2, created_at: "2026-12-30T11:00:00Z", content: "v2" },
    { section_id: "s1", version: 3, created_at: "2026-12-30T13:00:00Z", content: "v3" },
    { section_id: "s2", version: 1, created_at: "2026-12-30T10:00:00Z", content: "other" },
  ];
  const sections = [
    { id: "s1", currentVersion: 3 },
    { id: "s2", currentVersion: 1 },
  ];

  it("compares each section with its last version before the comment", () => {
    const out = changesSince(sections, versions, "2026-12-30T12:00:00Z");
    expect(out.get("s1")).toEqual({ changed: true, previous: "v2" });
    expect(out.get("s2")).toEqual({ changed: false, previous: "other" });
  });

  it("no comment means nothing is marked as changed", () => {
    const out = changesSince(sections, versions, null);
    expect([...out.values()].every((c) => !c.changed)).toBe(true);
  });

  it("is shown only while the comment is the open question", () => {
    expect(showChangesSince("in_review", true)).toBe(true);
    expect(showChangesSince("pending_approval", true)).toBe(true);
    expect(showChangesSince("approved", true)).toBe(false);
    expect(showChangesSince("sent", true)).toBe(false);
    expect(showChangesSince("pending_approval", false)).toBe(false);
  });
});

describe("roleVerb", () => {
  it("an approver reviewing someone else's proposal is Reviewing", () => {
    expect(roleVerb({ role: "approver", isOwner: false, status: "pending_approval" })).toBe("Reviewing as");
  });
  it("the owner of an editable proposal is Editing", () => {
    expect(roleVerb({ role: "salesperson", isOwner: true, status: "in_review" })).toBe("Editing as");
  });
  it("another salesperson, or anyone once it is sent, is Viewing", () => {
    expect(roleVerb({ role: "salesperson", isOwner: false, status: "in_review" })).toBe("Viewing as");
    expect(roleVerb({ role: "approver", isOwner: false, status: "sent" })).toBe("Viewing as");
    expect(roleVerb({ role: "salesperson", isOwner: true, status: "sending" })).toBe("Viewing as");
  });
});

describe("nextStepNote", () => {
  it("has a sentence for every status, for both roles, owner or not", () => {
    for (const status of PROPOSAL_STATUSES)
      for (const role of ["salesperson", "approver"] as const)
        for (const isOwner of [true, false]) {
          const note = nextStepNote({ status, role, isOwner, gaps: 0, changesRequested: false, blockedReason: null });
          expect(note.length, `${status} ${role} ${isOwner}`).toBeGreaterThan(10);
        }
  });

  it("counts the gaps for the owner", () => {
    expect(nextStepNote({ status: "in_review", role: "salesperson", isOwner: true, gaps: 2, changesRequested: false, blockedReason: null })).toBe(
      "Fill 2 gaps marked in amber, then submit it for approval.",
    );
  });

  it("explains self-approval is not allowed (A2)", () => {
    expect(nextStepNote({ status: "pending_approval", role: "approver", isOwner: true, gaps: 0, changesRequested: false, blockedReason: null })).toContain("another approver");
  });

  it("a blocking reason wins where the action is blocked", () => {
    expect(nextStepNote({ status: "approved", role: "salesperson", isOwner: false, gaps: 0, changesRequested: false, blockedReason: "Only the owner or an approver can send this proposal." })).toBe(
      "Only the owner or an approver can send this proposal.",
    );
  });
});

describe("milestones", () => {
  const base = { createdAt: "t0", firstGeneratedAt: "t1", lastSubmittedAt: "t3", lastChangesAt: null, approvedAt: "t4", sentAt: "t5" };

  it("a sent proposal has every step done", () => {
    const m = milestones({ ...base, status: "sent" });
    expect(m.map((x) => x.state)).toEqual(["done", "done", "done", "done", "done"]);
    expect(m.at(-1)?.at).toBe("t5");
  });

  it("waiting for approval marks Approved as now", () => {
    const m = milestones({ ...base, status: "pending_approval", lastChangesAt: "t2" });
    expect(m.map((x) => `${x.label}:${x.state}`)).toEqual([
      "Intake saved:done",
      "Drafted by Claude:done",
      "Changes requested:done",
      "Submitted for approval:done",
      "Approved:now",
      "Sent to client:todo",
    ]);
  });

  it("failures show in red at the right step", () => {
    expect(milestones({ ...base, status: "generation_failed", firstGeneratedAt: null })[1].state).toBe("failed");
    expect(milestones({ ...base, status: "send_failed" }).at(-1)?.state).toBe("failed");
  });

  it("a fresh draft has drafting as the current step and no times for future steps", () => {
    const m = milestones({ ...base, status: "generating", firstGeneratedAt: null, lastSubmittedAt: null, approvedAt: null, sentAt: null });
    expect(m[1]).toEqual({ label: "Drafted by Claude", state: "now", at: null });
    expect(m.slice(2).every((x) => x.at === null)).toBe(true);
  });
});

describe("changedUnitDetails (word-level highlight, 31 Dec side-panel finding)", () => {
  it("marks only the words added to a reworded line", () => {
    const [u] = changedUnitDetails("Our fee is 15% of base salary.", "Our fee is 15% of base salary, excluding VAT.");
    expect(u.text).toBe("Our fee is 15% of base salary, excluding VAT.");
    const marked = u.text.split(" ").filter((_, i) => u.words?.[i]);
    expect(marked).toEqual(["salary,", "excluding", "VAT."]);
  });

  it("highlights a new paragraph, or one that only lost words, in full", () => {
    expect(changedUnitDetails("First.", "First.\n\nA whole new paragraph here.")).toEqual([{ text: "A whole new paragraph here.", words: null }]);
    expect(changedUnitDetails("Fee is 15% of salary today", "Fee is 15% of salary")[0].words).toBeNull();
  });

  it("does not pair a line with an unrelated old line", () => {
    const [u] = changedUnitDetails("Kick-off in January.", "Our fee excludes VAT.");
    expect(u.words).toBeNull();
  });

  it("returns nothing when the text is unchanged", () => {
    expect(changedUnitDetails("Same.\n\n- a\n- b", "Same.\n\n- a\n- b")).toEqual([]);
  });
});

describe("openNotes (answered gaps leave the notes from Claude)", () => {
  const v1 = "Fee: [Needs input: placement fee percentage]. Start: [Needs input: start date].";
  it("drops a note whose gap was answered, keeps open gaps and plain warnings", () => {
    const now = "Fee: 18%. Start: [Needs input: start date].";
    const notes = ["Placement fee percentage", "Start date", "The notes mention a competitor; check before sending."];
    expect(openNotes(notes, [v1], [now], gapMarkers)).toEqual(["Start date", "The notes mention a competitor; check before sending."]);
  });
  it("matches notes written as markers too", () => {
    expect(openNotes(["[Needs input: placement fee percentage]"], [v1], ["Fee: 18%."], gapMarkers)).toEqual([]);
  });
});
