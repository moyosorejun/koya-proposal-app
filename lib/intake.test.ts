import { describe, expect, it } from "vitest";
import { LIMITS, normaliseLineBreaks, parseIntakeForm } from "./intake";

const NOW = new Date("2026-12-29T12:00:00Z");

const complete = {
  client_name: "Ada Obi",
  client_email: "Ada@Example.com ",
  company_name: "Brightpath Logistics",
  date_of_call: "2026-12-28",
  salesperson_name: "Sam Sales",
  client_needs_summary: "They need three senior engineers.",
  project_scope: "Recruit three senior backend engineers.",
  goals_and_objectives: "Ship the payments rebuild by Q2.",
  recommended_services: "Retained search, onboarding plan.",
  proposed_timeline: "8 weeks",
  estimated_pricing: "GBP 24,000 total",
  supporting_text: "",
};

describe("parseIntakeForm", () => {
  it("accepts a complete intake and tidies the email (E1)", () => {
    const r = parseIntakeForm(complete, NOW);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.intake.client_email).toBe("ada@example.com");
  });

  it("works with FormData from the browser", () => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(complete)) fd.set(k, v);
    expect(parseIntakeForm(fd, NOW).ok).toBe(true);
  });

  it.each(["client_name", "client_email", "company_name", "date_of_call", "salesperson_name"])(
    "a missing required field (%s) is refused with a field message (E2)",
    (field) => {
      const r = parseIntakeForm({ ...complete, [field]: "  " }, NOW);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.errors[field as keyof typeof r.errors]).toMatch(/Enter/);
    },
  );

  it("the six descriptive fields may be empty in Phase 2 (gap screen is Phase 3)", () => {
    const r = parseIntakeForm({ ...complete, estimated_pricing: "", proposed_timeline: "" }, NOW);
    expect(r.ok).toBe(true);
  });

  it.each(["not-an-email", "ada@", "@example.com", "ada example.com"])("refuses the email %s (E5)", (email) => {
    const r = parseIntakeForm({ ...complete, client_email: email }, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.client_email).toMatch(/valid email/);
  });

  it("refuses a future date of call (E6)", () => {
    const r = parseIntakeForm({ ...complete, date_of_call: "2027-03-01" }, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.date_of_call).toMatch(/future/);
  });

  it("accepts today, even across time zones", () => {
    expect(parseIntakeForm({ ...complete, date_of_call: "2026-12-29" }, NOW).ok).toBe(true);
    expect(parseIntakeForm({ ...complete, date_of_call: "2026-12-30" }, NOW).ok).toBe(true);
  });

  it.each([
    ["1899-05-01", /before the year 2000/],
    ["2026-02-30", /does not exist/],
    ["28/12/2026", /full date/],
  ])("refuses the absurd date %s (E6)", (date, message) => {
    const r = parseIntakeForm({ ...complete, date_of_call: date }, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.date_of_call).toMatch(message);
  });

  it("refuses a field over its limit with the limit in the message (E7)", () => {
    const r = parseIntakeForm({ ...complete, project_scope: "x".repeat(LIMITS.project_scope + 1) }, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.project_scope).toContain(String(LIMITS.project_scope));
  });

  it("caps supporting material at 20,000 characters (A13)", () => {
    const r = parseIntakeForm({ ...complete, supporting_text: "y".repeat(20001) }, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.supporting_text).toMatch(/too long/);
  });

  it("gives the typed values back so the form can be refilled", () => {
    const r = parseIntakeForm({ ...complete, client_email: "bad" }, NOW);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.values.company_name).toBe("Brightpath Logistics");
  });
});

describe("line breaks sent by the browser (side-panel finding, 31 Dec)", () => {
  it("turns the two-character breaks a form sends back into one", () => {
    expect(normaliseLineBreaks("a\r\nb\rc\nd")).toBe("a\nb\nc\nd");
  });

  it("a notes box that fits on screen is not refused because the browser doubled its line breaks", () => {
    const lines = Array.from({ length: 200 }, () => "x".repeat(LIMITS.supporting_text / 200 - 1)).join("\r\n");
    const r = parseIntakeForm({ supporting_text: lines } as Record<string, unknown>);
    expect(r.ok ? null : r.errors.supporting_text).toBeFalsy();
  });
});
