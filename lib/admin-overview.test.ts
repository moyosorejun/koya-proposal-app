import { describe, expect, it } from "vitest";
import { byDay, stageCounts, successRate } from "./admin-overview";

const now = new Date("2027-01-01T18:00:00Z");

describe("byDay", () => {
  it("makes one bucket per calendar day, oldest first, and counts rows into the right day", () => {
    const rows = [{ at: "2027-01-01T09:00:00Z" }, { at: "2027-01-01T10:00:00Z" }, { at: "2026-12-31T23:30:00Z" }, { at: "2026-12-01T10:00:00Z" }, { at: "bad" }];
    const b = byDay(rows, (r) => r.at, 3, now, "UTC");
    expect(b.map((x) => x.key)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
    expect(b.map((x) => x.value)).toEqual([0, 1, 2]);
  });
  it("sums a value when given one (Claude spend per day)", () => {
    const b = byDay([{ at: "2027-01-01T09:00:00Z", c: 0.02 }, { at: "2027-01-01T11:00:00Z", c: 0.03 }], (r) => r.at, 1, now, "UTC", (r) => r.c);
    expect(b[0].value).toBeCloseTo(0.05);
  });
});

describe("successRate and stageCounts", () => {
  it("gives a whole percentage, or null with nothing to count", () => {
    expect(successRate(9, 10)).toBe(90);
    expect(successRate(0, 0)).toBeNull();
  });
  it("counts proposals per stage", () => {
    expect(stageCounts(["draft", "in_review", "pending_approval", "sent", "send_failed"]).map((s) => s.value)).toEqual([2, 1, 1, 1]);
  });
});
