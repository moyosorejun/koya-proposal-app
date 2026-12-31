import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/events", () => ({ logEvent: vi.fn(async () => ({ logged: true })) }));

import type { Db } from "@/lib/proposal/service";
import { checkHeartbeat, checkStuck, HEARTBEAT_STALE_MS, timed } from "./health";

/** Answers every query with `reply`, whatever the chain. */
const dbAnswering = (reply: (table: string, filters: unknown[][]) => unknown) =>
  ({
    from: (table: string) => {
      const filters: unknown[][] = [];
      const b: Record<string, unknown> = {};
      for (const m of ["select", "order", "limit", "in"]) b[m] = () => b;
      for (const m of ["eq", "lt"]) b[m] = (...a: unknown[]) => (filters.push([m, ...a]), b);
      b.then = (ok: (v: unknown) => unknown) => Promise.resolve(reply(table, filters)).then(ok);
      return b;
    },
  }) as unknown as Db;

const NOW = new Date("2027-01-02T12:00:00Z");
const beat = (hoursAgo: number, over: Record<string, unknown> = {}) => ({
  ran_at: new Date(NOW.getTime() - hoursAgo * 3600_000).toISOString(),
  source: "cron",
  stuck_found: 0,
  stuck_fixed: 0,
  ok: true,
  error: null,
  duration_ms: 40,
  ...over,
});

describe("timed (each source check has its own limit, row 12)", () => {
  it("turns a hang into 'down' after the limit, without throwing", async () => {
    const r = await timed(() => new Promise(() => undefined), 30);
    expect(r.state).toBe("down");
    expect(r.summary).toMatch(/No answer within/);
  });

  it("turns a throw into 'down' with the reason", async () => {
    const r = await timed(async () => {
      throw new Error("ECONNREFUSED");
    });
    expect(r).toMatchObject({ state: "down", detail: "ECONNREFUSED" });
  });
});

describe("checkHeartbeat (row 14)", () => {
  it("is down when the check has never run", async () => {
    const r = await checkHeartbeat(dbAnswering(() => ({ data: [] })), NOW);
    expect(r.state).toBe("down");
    expect(r.summary).toMatch(/never run/);
  });

  it("is ok when the daily job ran within 26 hours", async () => {
    const r = await checkHeartbeat(dbAnswering(() => ({ data: [beat(3)] })), NOW);
    expect(r.state).toBe("ok");
  });

  it("warns when the daily job is older than 26 hours, even if a manual run is recent", async () => {
    const stale = HEARTBEAT_STALE_MS / 3600_000 + 1;
    const r = await checkHeartbeat(
      dbAnswering((_t, filters) => ({ data: filters.some((f) => f[1] === "source") ? [beat(stale)] : [beat(0.1, { source: "manual" })] })),
      NOW,
    );
    expect(r.state).toBe("warn");
  });

  it("is down when the last run failed, showing why", async () => {
    const r = await checkHeartbeat(dbAnswering(() => ({ data: [beat(1, { ok: false, error: "db down" })] })), NOW);
    expect(r).toMatchObject({ state: "down", detail: "db down" });
  });
});

describe("checkStuck", () => {
  it("counts proposals older than 10 minutes and warns", async () => {
    const r = await checkStuck(dbAnswering(() => ({ count: 2 })), NOW);
    expect(r).toMatchObject({ state: "warn", count: 2 });
  });

  it("is ok at zero, down when it cannot count", async () => {
    expect((await checkStuck(dbAnswering(() => ({ count: 0 })), NOW)).state).toBe("ok");
    expect((await checkStuck(dbAnswering(() => ({ error: { message: "x" } })), NOW)).state).toBe("down");
  });
});

describe("recentErrors (side-panel finding 7)", () => {
  it("leaves out wrong-password sign-ins but keeps a sign-in refused because the service was down", async () => {
    const { recentErrors, isWrongPassword } = await import("./health");
    const rows = [
      { id: "1", type: "sign_in_failed", message: "Sign-in failed (invalid credentials).", created_at: "2027-01-02T12:00:00Z", proposal_id: null, detail: { reason: "invalid_credentials" } },
      { id: "2", type: "sign_in_failed", message: "Sign-in failed (auth unavailable).", created_at: "2027-01-02T11:59:00Z", proposal_id: null, detail: { reason: "auth_unavailable" } },
      { id: "3", type: "email_failed", message: "Gmail refused.", created_at: "2027-01-02T11:58:00Z", proposal_id: "p1", detail: null },
    ];
    const r = await recentErrors(dbAnswering(() => ({ data: rows, error: null })));
    expect(r.ok && r.rows.map((e) => e.id)).toEqual(["2", "3"]);
    expect(r.ok && "detail" in r.rows[0]).toBe(false);
    expect(isWrongPassword({ type: "edit_conflict", detail: { reason: "invalid_credentials" } })).toBe(false);
  });
});
