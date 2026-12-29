import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { chipTones } from "@/lib/ui/tokens";
import { isProposalStatus, PROPOSAL_STATUSES, railSteps, STATUS_DISPLAY } from "./status";

describe("proposal statuses", () => {
  it("match the status check constraint in the Phase 1 migration", () => {
    const sql = readFileSync(
      path.join(process.cwd(), "supabase/migrations/20261228120000_phase1_foundation.sql"),
      "utf8",
    );
    const block = sql.match(/status\s+text not null default 'draft' check \(status in \(([^)]*)\)/);
    expect(block).not.toBeNull();
    const fromSql = [...block![1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    expect([...fromSql].sort()).toEqual([...PROPOSAL_STATUSES].sort());
  });

  it.each(PROPOSAL_STATUSES)("%s has a label, a known tone and 4 rail steps", (status) => {
    const d = STATUS_DISPLAY[status];
    expect(d.label.length).toBeGreaterThan(0);
    expect(chipTones[d.tone]).toBeDefined();
    expect(railSteps(status)).toHaveLength(4);
  });

  it("only generating and sending pulse", () => {
    const pulsing = PROPOSAL_STATUSES.filter((s) => STATUS_DISPLAY[s].pulse);
    expect(pulsing).toEqual(["generating", "sending"]);
  });

  it("recognises statuses", () => {
    expect(isProposalStatus("sent")).toBe(true);
    expect(isProposalStatus("deleted")).toBe(false);
    expect(isProposalStatus(3)).toBe(false);
  });

  it("marks failed steps on the rail", () => {
    expect(railSteps("generation_failed")).toContain("failed");
    expect(railSteps("send_failed")[3]).toBe("failed");
    expect(railSteps("sent")).toEqual(["done", "done", "done", "done"]);
  });
});
