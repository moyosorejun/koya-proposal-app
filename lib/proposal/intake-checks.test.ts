import { describe, expect, it } from "vitest";
import { findDuplicates, priceMismatch, startedWhen } from "./intake-checks";

const NOW = new Date("2027-01-01T12:00:00Z");
const row = (over: Partial<{ id: string; company_name: string; client_email: string; status: string; created_at: string }>) => ({
  id: "p1",
  company_name: "Acme Ltd",
  client_email: "dana@acme.test",
  status: "in_review",
  created_at: "2026-12-30T10:00:00Z",
  ...over,
});

describe("duplicate warning (A18, E38)", () => {
  it("matches the same client email, ignoring case and spaces", () => {
    expect(findDuplicates([row({})], { company: "Other", email: "  DANA@acme.test " }, NOW)).toHaveLength(1);
  });
  it("matches the same company", () => {
    expect(findDuplicates([row({ client_email: "x@y.test" })], { company: "acme  ltd", email: "new@acme.test" }, NOW)).toHaveLength(1);
  });
  it("ignores sent proposals and ones older than 14 days", () => {
    expect(findDuplicates([row({ status: "sent" }), row({ id: "p2", created_at: "2026-12-10T10:00:00Z" })], { company: "Acme Ltd", email: "" }, NOW)).toEqual([]);
  });
  it("ignores other clients and an empty form", () => {
    expect(findDuplicates([row({})], { company: "Brightwave", email: "a@b.test" }, NOW)).toEqual([]);
    expect(findDuplicates([row({})], { company: "", email: "" }, NOW)).toEqual([]);
  });
  it("lists the newest first", () => {
    const r = findDuplicates([row({ id: "old" }), row({ id: "new", created_at: "2026-12-31T10:00:00Z" })], { company: "Acme Ltd", email: "" }, NOW);
    expect(r.map((x) => x.id)).toEqual(["new", "old"]);
  });
});

describe("price consistency check", () => {
  it("flags a price in the notes that the pricing field does not have", () => {
    expect(priceMismatch("$9,800 fixed fee", "As agreed on the call, the budget is $12,000.")).toEqual({ notes: ["$12,000"], field: ["$9,800"] });
  });
  it("is quiet when the notes agree with the pricing field", () => {
    expect(priceMismatch("$12,000 fixed fee", "Budget: $12,000.")).toBeNull();
  });
  it("is quiet when the notes have no prices", () => {
    expect(priceMismatch("$9,800", "Start in January, 8 weeks.")).toBeNull();
  });
  it("lists each differing price once", () => {
    expect(priceMismatch("£5,000", "£7,500 or £7,500, maybe £8k")?.notes).toEqual(["£7,500", "£8k"]);
  });
});

describe("when a duplicate was started", () => {
  const now = new Date(2027, 0, 1, 14, 36); // 1 Jan, 14:36 on this clock
  it("counts calendar days, not 24-hour blocks", () => {
    expect(startedWhen(new Date(2026, 11, 31, 22, 0).toISOString(), now)).toBe("yesterday");
    expect(startedWhen(new Date(2027, 0, 1, 0, 5).toISOString(), now)).toBe("today");
    expect(startedWhen(new Date(2026, 11, 29, 23, 59).toISOString(), now)).toBe("3 days ago");
  });
  it("never breaks on a bad date", () => {
    expect(startedWhen("not a date", now)).toBe("recently");
  });
});
