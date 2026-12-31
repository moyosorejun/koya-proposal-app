import { describe, expect, it } from "vitest";
import { summariseUsage, usd, type UsageRow } from "./usage";

const r = (over: Partial<UsageRow>): UsageRow => ({
  proposal_id: "p1",
  purpose: "generate",
  model: "claude-sonnet-5-6",
  input_tokens: 1000,
  output_tokens: 2000,
  cost_usd: "0.040000",
  duration_ms: 30000,
  status: "success",
  created_at: "2027-01-01T10:00:00Z",
  ...over,
});

describe("Claude usage panel (A11)", () => {
  it("adds up spend, tokens and the share of the $75 cap", () => {
    const s = summariseUsage([r({}), r({ purpose: "regenerate", cost_usd: 0.01, duration_ms: 9000, created_at: "2027-01-01T11:00:00Z" })]);
    expect(s.calls).toBe(2);
    expect(s.spend).toBeCloseTo(0.05);
    expect(s.budgetUsed).toBeCloseTo(0.05 / 75);
    expect(s.inputTokens).toBe(2000);
    expect(s.latest[0].purpose).toBe("regenerate");
  });

  it("averages cost per proposal, counting Fill from document calls too", () => {
    const s = summariseUsage([r({}), r({ proposal_id: "p2", cost_usd: 0.02 }), r({ proposal_id: null, purpose: "fill", cost_usd: 0.04 })]);
    expect(s.proposals).toBe(2);
    expect(s.avgPerProposal).toBeCloseTo(0.05);
  });

  it("finds the slowest call and the average Generate time, counting successes only", () => {
    const s = summariseUsage([r({ duration_ms: 20000 }), r({ duration_ms: 90000, status: "error" }), r({ duration_ms: 40000 })]);
    expect(s.slowest?.ms).toBe(90000);
    expect(s.avgGenerateMs).toBe(30000);
    expect(s.succeeded).toBe(2);
  });

  it("copes with no calls at all", () => {
    expect(summariseUsage([])).toMatchObject({ calls: 0, spend: 0, avgPerProposal: null, slowest: null });
  });

  it("formats small and large sums", () => {
    expect(usd(0.0412)).toBe("$0.0412");
    expect(usd(3.2)).toBe("$3.20");
  });
});
