// TEST MODE (A22, E42): a switch fires once, never breaks a real action by accident, and is logged.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/events", () => ({ logEvent: vi.fn(async () => ({ logged: true })) }));

import { logEvent } from "@/lib/events";
import { armFlag, isTestKind, takeFlag, TEST_KINDS, TEST_KIND_LABELS, TEST_KIND_NOTES } from "./test-mode";

type Reply = { data?: unknown; error?: { message: string; code?: string } | null };
function fake(reply: (op: string, filters: unknown[][]) => Reply) {
  const ops: Array<{ op: string; filters: unknown[][]; values?: unknown }> = [];
  const db = {
    from: () => {
      const rec = { op: "select", filters: [] as unknown[][], values: undefined as unknown };
      ops.push(rec);
      const b: Record<string, unknown> = {};
      b.select = () => b;
      b.update = (v: unknown) => ((rec.op = "update"), (rec.values = v), b);
      b.insert = (v: unknown) => ((rec.op = "insert"), (rec.values = v), b);
      for (const m of ["eq", "is", "gt", "lte", "order"]) b[m] = (...a: unknown[]) => (rec.filters.push([m, ...a]), b);
      b.single = () => Promise.resolve(reply(rec.op, rec.filters));
      b.then = (ok: (v: unknown) => unknown) => Promise.resolve(reply(rec.op, rec.filters)).then(ok);
      return b;
    },
  };
  return { db, ops };
}

beforeEach(() => vi.clearAllMocks());

describe("takeFlag", () => {
  it("uses an armed, unexpired, unused flag in one conditional update, and logs the use", async () => {
    const { db, ops } = fake(() => ({ data: [{ id: "f1" }] }));
    expect(await takeFlag(db, "smtp", { proposalId: "p1", actorId: "u1" })).toBe(true);
    const f = ops[0].filters.map((x) => x.slice(0, 2).join(":"));
    expect(f).toEqual(expect.arrayContaining(["eq:failure_kind", "is:consumed_at", "is:cancelled_at", "gt:expires_at"]));
    expect(vi.mocked(logEvent).mock.calls[0][0]).toMatchObject({ type: "test_mode_used", proposalId: "p1" });
  });

  it("returns false when nothing is armed (the normal case)", async () => {
    const { db } = fake(() => ({ data: [] }));
    expect(await takeFlag(db, "smtp", { proposalId: "p1", actorId: "u1" })).toBe(false);
    expect(logEvent).not.toHaveBeenCalled();
  });

  it("returns false on a database error: TEST MODE never breaks a real action by accident", async () => {
    const { db } = fake(() => ({ error: { message: "down" } }));
    expect(await takeFlag(db, "smtp", { proposalId: "p1", actorId: "u1" })).toBe(false);
    const throwing = { from: () => { throw new Error("no client"); } };
    expect(await takeFlag(throwing, "smtp", { proposalId: null, actorId: null })).toBe(false);
  });
});

describe("armFlag", () => {
  it("says so when that switch is already armed", async () => {
    const { db } = fake((op) => (op === "insert" ? { error: { message: "dup", code: "23505" } } : { data: [] }));
    const r = await armFlag(db, "pdf", "a1", "Ada");
    expect(r).toEqual({ ok: false, message: "That failure is already armed." });
  });

  it("clears an expired unused flag first, then arms and logs", async () => {
    const { db, ops } = fake((op) => (op === "insert" ? { data: { id: "f2" } } : { data: [] }));
    const r = await armFlag(db, "pdf", "a1", "Ada");
    expect(r.ok).toBe(true);
    expect(ops.map((o) => o.op)).toEqual(["update", "insert"]);
    expect(vi.mocked(logEvent).mock.calls[0][0]).toMatchObject({ type: "test_mode_armed", actorId: "a1" });
  });
});

describe("the switch list", () => {
  it("every kind has a label and a note, and unknown kinds are refused", () => {
    for (const k of TEST_KINDS) {
      expect(TEST_KIND_LABELS[k].title.length).toBeGreaterThan(5);
      expect(TEST_KIND_NOTES[k].length).toBeGreaterThan(20);
    }
    expect(isTestKind("drop_tables")).toBe(false);
    expect(isTestKind("smtp")).toBe(true);
  });
});
