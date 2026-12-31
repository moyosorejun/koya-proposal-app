// The stuck check (A20, E41, row 13): every case, with a scripted fake database.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/events", () => ({ logEvent: vi.fn(async () => ({ logged: true })) }));

import { logEvent } from "@/lib/events";
import type { Db } from "./service";
import { recoverStuck, runWatchdogWithHeartbeat, STUCK_AFTER_MS } from "./watchdog";

type Call = { table: string; op: string; values?: Record<string, unknown>; filters: Array<[string, string, unknown]> };
type Reply = { data?: unknown; error?: { message: string } | null };

function fakeDb(answer: (c: Call) => Reply) {
  const calls: Call[] = [];
  const from = (table: string) => {
    const call: Call = { table, op: "select", filters: [] };
    const settle = () => {
      calls.push(call);
      const r = answer(call);
      return { data: r.data ?? null, error: r.error ?? null };
    };
    const b: Record<string, unknown> = {};
    const chain = (name: string, fn?: (...a: unknown[]) => void) => {
      b[name] = (...a: unknown[]) => {
        fn?.(...a);
        return b;
      };
    };
    chain("select");
    chain("update", (v) => Object.assign(call, { op: "update", values: v }));
    chain("insert", (v) => Object.assign(call, { op: "insert", values: v }));
    for (const f of ["eq", "in", "lt", "is"]) chain(f, (col, val) => call.filters.push([f, String(col), val]));
    chain("order");
    chain("limit");
    b.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) => Promise.resolve(settle()).then(ok, bad);
    return b;
  };
  return { db: { from } as unknown as Db, calls };
}

const NOW = new Date("2027-01-01T12:00:00Z");
const longAgo = new Date(NOW.getTime() - STUCK_AFTER_MS - 60_000).toISOString();
const updates = (calls: Call[], table: string) => calls.filter((c) => c.table === table && c.op === "update");

beforeEach(() => vi.clearAllMocks());

describe("recoverStuck", () => {
  it("moves a proposal stuck in generating to generation_failed, only if it is still stuck", async () => {
    const { db, calls } = fakeDb((c) =>
      c.table === "proposals" && c.op === "select"
        ? { data: [{ id: "p1", status: "generating", status_changed_at: longAgo, approved_fingerprint: null }] }
        : { data: [{ id: "p1" }] },
    );
    const r = await recoverStuck(db, { source: "cron", now: NOW });
    expect(r).toMatchObject({ found: 1, fixed: 1, errors: [] });
    const u = updates(calls, "proposals")[0];
    expect(u.values).toMatchObject({ status: "generation_failed" });
    expect(String(u.values?.last_error)).toMatch(/Timed out, please retry/);
    expect(u.filters).toContainEqual(["eq", "status", "generating"]);
    expect(u.filters.some(([f, col]) => f === "lt" && col === "status_changed_at")).toBe(true);
    expect(vi.mocked(logEvent).mock.calls[0][0]).toMatchObject({ type: "stuck_timeout", proposalId: "p1" });
  });

  it("only looks at proposals older than 10 minutes", async () => {
    const { db, calls } = fakeDb(() => ({ data: [] }));
    await recoverStuck(db, { source: "dashboard", now: NOW });
    const lt = calls[0].filters.find(([f, col]) => f === "lt" && col === "status_changed_at")!;
    expect(Date.parse(String(lt[2]))).toBe(NOW.getTime() - STUCK_AFTER_MS);
  });

  it("a send stuck with its email recorded as sent becomes sent", async () => {
    const { db, calls } = fakeDb((c) => {
      if (c.table === "proposals" && c.op === "select") return { data: [{ id: "p1", status: "sending", status_changed_at: longAgo, approved_fingerprint: "fp" }] };
      if (c.table === "deliveries" && c.op === "select") return { data: [{ id: "d1", status: "sent", approved_fingerprint: "fp" }] };
      return { data: [{ id: "p1" }] };
    });
    await recoverStuck(db, { source: "cron", now: NOW });
    expect(updates(calls, "proposals")[0].values).toMatchObject({ status: "sent" });
    expect(updates(calls, "deliveries")).toHaveLength(0);
  });

  it("a send stuck mid-way marks the delivery uncertain FIRST, then the proposal send_failed", async () => {
    const { db, calls } = fakeDb((c) => {
      if (c.table === "proposals" && c.op === "select") return { data: [{ id: "p1", status: "sending", status_changed_at: longAgo, approved_fingerprint: "fp" }] };
      if (c.table === "deliveries" && c.op === "select") return { data: [{ id: "d1", status: "sending", approved_fingerprint: "fp" }] };
      return { data: [{ id: "x" }] };
    });
    await recoverStuck(db, { source: "cron", now: NOW });
    const order = calls.filter((c) => c.op === "update").map((c) => `${c.table}:${c.values?.status ?? "locks"}`);
    expect(order.slice(0, 2)).toEqual(["deliveries:uncertain", "proposals:send_failed"]);
    expect(String(updates(calls, "proposals")[0].values?.last_error)).toMatch(/check the koyaops Sent folder/);
  });

  it("a single page load checks only that proposal and leaves section locks alone", async () => {
    const { db, calls } = fakeDb(() => ({ data: [] }));
    await recoverStuck(db, { source: "page", proposalId: "p9", now: NOW });
    expect(calls[0].filters).toContainEqual(["eq", "id", "p9"]);
    expect(calls.some((c) => c.table === "proposal_sections")).toBe(false);
  });

  it("someone else fixing it first is not counted twice", async () => {
    const { db } = fakeDb((c) =>
      c.table === "proposals" && c.op === "select" ? { data: [{ id: "p1", status: "generating", status_changed_at: longAgo, approved_fingerprint: null }] } : { data: [] },
    );
    const r = await recoverStuck(db, { source: "cron", now: NOW });
    expect(r).toMatchObject({ found: 1, fixed: 0 });
    expect(logEvent).not.toHaveBeenCalled();
  });

  it("reports a database error instead of throwing", async () => {
    const { db } = fakeDb(() => ({ error: { message: "down" } }));
    const r = await recoverStuck(db, { source: "cron", now: NOW });
    expect(r.errors[0]).toMatch(/Could not look for stuck proposals: down/);
  });
});

describe("heartbeat (row 14)", () => {
  it("records ok with the counts", async () => {
    const { db, calls } = fakeDb(() => ({ data: [] }));
    const r = await runWatchdogWithHeartbeat(db, "manual");
    expect(r.heartbeat).toBe(true);
    expect(calls.find((c) => c.table === "watchdog_heartbeats")?.values).toMatchObject({ source: "manual", ok: true, stuck_found: 0 });
  });

  it("records a failed run as not ok, with the reason", async () => {
    const { db, calls } = fakeDb((c) => (c.table === "watchdog_heartbeats" ? { data: null } : { error: { message: "down" } }));
    await runWatchdogWithHeartbeat(db, "cron");
    expect(calls.find((c) => c.table === "watchdog_heartbeats")?.values).toMatchObject({ ok: false, error: expect.stringMatching(/down/) });
  });
});
