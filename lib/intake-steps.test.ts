import { describe, expect, it } from "vitest";
import { FIELD_EXAMPLES, FIELD_HINTS, INTAKE_FIELDS } from "./intake";
import { clearDrafts, draftKey, filledCount, firstStepWithError, hasTyping, parseDraft, readiness, STEPS, stepOf, validateStep } from "./intake-steps";

const NOW = new Date("2026-12-30T12:00:00Z");
const good = {
  client_name: "Priya Shah",
  client_email: "priya@northwind.co.uk",
  company_name: "Northwind Logistics",
  date_of_call: "2026-12-29",
  salesperson_name: "Jordan Ellis",
};

describe("steps", () => {
  it("every intake field, plus supporting material, is in exactly one step", () => {
    const all = STEPS.flatMap((s) => s.fields as readonly string[]);
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual([...INTAKE_FIELDS, "supporting_text"].sort());
  });

  it("every field has a hint and an example entry", () => {
    for (const f of INTAKE_FIELDS) {
      expect(FIELD_HINTS[f].length, f).toBeGreaterThan(5);
      expect(typeof FIELD_EXAMPLES[f]).toBe("string");
    }
  });

  it("finds the step of a field", () => {
    expect(stepOf("client_email")).toBe(0);
    expect(stepOf("supporting_text")).toBe(1);
    expect(stepOf("estimated_pricing")).toBe(2);
  });

  it("opens the first step with a server error", () => {
    expect(firstStepWithError({ estimated_pricing: "Too long", project_scope: "Too long" })).toBe(1);
    expect(firstStepWithError({ client_email: "Enter a valid email" })).toBe(0);
    expect(firstStepWithError({})).toBeNull();
  });
});

describe("validateStep uses the server's rules", () => {
  it("step 1 passes with the five required fields", () => {
    expect(validateStep(good, 0, NOW)).toEqual({});
  });

  it("step 1 reports each missing or wrong field (E2, E5, E6)", () => {
    const errors = validateStep({ ...good, client_name: "  ", client_email: "priya@", date_of_call: "2027-02-01" }, 0, NOW);
    expect(Object.keys(errors).sort()).toEqual(["client_email", "client_name", "date_of_call"]);
    expect(errors.date_of_call).toContain("future");
  });

  it("a non-existent date is refused (30 February)", () => {
    expect(validateStep({ ...good, date_of_call: "2026-02-30" }, 0, NOW).date_of_call).toBe("That date does not exist.");
  });

  it("step 1 ignores problems in later steps; later steps ignore step 1", () => {
    const tooLong = "x".repeat(4001);
    expect(validateStep({ ...good, project_scope: tooLong }, 0, NOW)).toEqual({});
    expect(validateStep({ project_scope: tooLong }, 1, NOW).project_scope).toContain("too long");
    expect(validateStep({}, 2, NOW)).toEqual({});
  });

  it("supporting material over the cap is refused at step 2 (E7)", () => {
    expect(validateStep({ supporting_text: "x".repeat(20_001) }, 1, NOW).supporting_text).toContain("too long");
  });
});

describe("readiness and progress", () => {
  it("flags empty and vague optional fields", () => {
    const r = readiness({ project_scope: "TBD", goals_and_objectives: "Fill 8 roles by March", estimated_pricing: "..." });
    const byField = Object.fromEntries(r.map((x) => [x.field, x.problem]));
    expect(byField.project_scope).toBe("looks thin");
    expect(byField.estimated_pricing).toBe("looks thin");
    expect(byField.client_needs_summary).toBe("missing");
    expect(byField.goals_and_objectives).toBeUndefined();
  });

  it("counts filled fields per step, ignoring blanks", () => {
    expect(filledCount({ client_name: "A", client_email: " " }, 0)).toEqual({ filled: 1, total: 5 });
    expect(filledCount({ supporting_text: "notes" }, 1)).toEqual({ filled: 0, total: 4 });
  });
});

describe("parseDraft (restoring typing after a reload)", () => {
  it("restores known string fields only", () => {
    expect(parseDraft(JSON.stringify({ client_name: "Priya", evil: "<script>", client_email: 5 }))).toEqual({ client_name: "Priya" });
  });

  it("ignores broken, empty or unexpected data", () => {
    expect(parseDraft(null)).toBeNull();
    expect(parseDraft("{not json")).toBeNull();
    expect(parseDraft("[]")).toBeNull();
    expect(parseDraft(JSON.stringify({ client_name: "   " }))).toBeNull();
  });

  it("caps very long saved values", () => {
    expect(parseDraft(JSON.stringify({ supporting_text: "x".repeat(50_000) }))?.supporting_text).toHaveLength(25_000);
  });
});

describe("fixes from the 31 Dec side-panel test", () => {
  it("flags pricing that has words but no figure (it would only become a [Needs input] gap)", () => {
    const byField = (v: Record<string, string>) => Object.fromEntries(readiness(v).map((x) => [x.field, x.problem]));
    expect(byField({ estimated_pricing: "To be agreed after the call" }).estimated_pricing).toBe("has no figure");
    expect(byField({ estimated_pricing: "15% of first-year salary" }).estimated_pricing).toBeUndefined();
    expect(byField({ estimated_pricing: "£4,500 per hire" }).estimated_pricing).toBeUndefined();
  });

  it("does not call a draft 'restored' when it only holds the pre-filled salesperson name", () => {
    const defaults = { salesperson_name: "Jordan Ellis" };
    expect(hasTyping({ salesperson_name: "Jordan Ellis" }, defaults)).toBe(false);
    expect(hasTyping({ salesperson_name: " Jordan Ellis ", client_name: "  " }, defaults)).toBe(false);
    expect(hasTyping({ salesperson_name: "Jordan Ellis", client_name: "Priya" }, defaults)).toBe(true);
    expect(hasTyping({ salesperson_name: "Sam Lee" }, defaults)).toBe(true);
  });
});

describe("intake drafts are per person (side-panel finding, 31 Dec)", () => {
  function store(entries: Record<string, string>) {
    const m = new Map(Object.entries(entries));
    return {
      get length() { return m.size; },
      key: (i: number) => [...m.keys()][i] ?? null,
      removeItem: (k: string) => void m.delete(k),
      keys: () => [...m.keys()],
    };
  }

  it("gives each signed-in user their own key", () => {
    expect(draftKey("ada")).not.toBe(draftKey("jordan"));
  });

  it("clears every intake draft, including the old shared one, and nothing else", () => {
    const s = store({ [draftKey("ada")]: "{}", [draftKey("jordan")]: "{}", "koya:intake-draft:v1": "{}", "other:thing": "x" });
    clearDrafts(s);
    expect(s.keys()).toEqual(["other:thing"]);
  });
});
