import { afterEach, describe, expect, it, vi } from "vitest";
import { logEvent, MAX_MESSAGE, redactDetail, type EventWriter } from "./events";

type Result = { error: { message: string } | null; status?: number };

/** A fake Supabase client that records what was written. */
function fakeClient(insertResults: Result[]) {
  const inserts: Record<string, unknown>[] = [];
  const updates: { table: string; values: Record<string, unknown>; id: string }[] = [];
  let call = 0;
  const client: EventWriter = {
    from(table) {
      return {
        insert(row) {
          inserts.push(row);
          return Promise.resolve(insertResults[Math.min(call++, insertResults.length - 1)]);
        },
        update(values) {
          return {
            eq(_column, id) {
              updates.push({ table, values, id });
              return Promise.resolve({ error: null });
            },
          };
        },
      };
    },
  };
  return { client, inserts, updates };
}

const noWait = { sleep: () => Promise.resolve(), baseDelayMs: 1 };

afterEach(() => vi.restoreAllMocks());

describe("logEvent", () => {
  it("writes one row and reports success", async () => {
    const { client, inserts } = fakeClient([{ error: null, status: 201 }]);
    const result = await logEvent(
      { type: "signed_in", status: "success", message: "Signed in.", actorId: "u1", detail: { email: "a@b.co" } },
      { client, retry: noWait },
    );
    expect(result).toEqual({ logged: true });
    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({ type: "signed_in", actor_id: "u1", proposal_id: null, detail: { email: "a@b.co" } });
  });

  it("retries a temporary failure, then succeeds", async () => {
    const { client, inserts } = fakeClient([{ error: { message: "busy" }, status: 503 }, { error: null, status: 201 }]);
    const result = await logEvent({ type: "x", status: "info", message: "m" }, { client, retry: noWait });
    expect(result).toEqual({ logged: true });
    expect(inserts).toHaveLength(2);
  });

  it("never throws when logging fails: returns logged false, tells the console, notes the proposal", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const { client, inserts, updates } = fakeClient([{ error: { message: "database down" }, status: 503 }]);

    const result = await logEvent(
      { type: "send_started", status: "info", message: "Sending.", proposalId: "p1" },
      { client, retry: noWait },
    );

    expect(result).toEqual({ logged: false, error: "database down" });
    expect(inserts).toHaveLength(3); // first try plus 2 retries
    expect(consoleError).toHaveBeenCalledOnce();
    expect(updates).toEqual([
      { table: "proposals", id: "p1", values: { last_logging_error: 'Logging failed for "send_started": database down' } },
    ]);
  });

  it("does not retry an error that will not go away (for example a refused write)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { client, inserts } = fakeClient([{ error: { message: "permission denied" }, status: 403 }]);
    const result = await logEvent({ type: "x", status: "info", message: "m" }, { client, retry: noWait });
    expect(result.logged).toBe(false);
    expect(inserts).toHaveLength(1);
  });

  it("shortens a very long message to fit the database rule", async () => {
    const { client, inserts } = fakeClient([{ error: null }]);
    await logEvent({ type: "x", status: "info", message: "a".repeat(5000) }, { client, retry: noWait });
    expect((inserts[0].message as string).length).toBe(MAX_MESSAGE);
  });

  it("removes secrets before writing", async () => {
    const { client, inserts } = fakeClient([{ error: null }]);
    await logEvent(
      { type: "x", status: "info", message: "m", detail: { email: "a@b.co", password: "hunter2" } },
      { client, retry: noWait },
    );
    expect(inserts[0].detail).toEqual({ email: "a@b.co", password: "[removed]" });
  });
});

describe("redactDetail", () => {
  it("removes secret-looking fields at any depth and keeps the rest", () => {
    const out = redactDetail({
      section_key: "pricing",
      reason: "invalid_credentials",
      apiKey: "x",
      nested: { Authorization: "Bearer x", refresh_token: "y", list: [{ "smtp-password": "z", ok: 1 }] },
    });
    expect(out).toEqual({
      section_key: "pricing",
      reason: "invalid_credentials",
      apiKey: "[removed]",
      nested: { Authorization: "[removed]", refresh_token: "[removed]", list: [{ "smtp-password": "[removed]", ok: 1 }] },
    });
  });

  it("turns errors into plain name and message", () => {
    expect(redactDetail({ error: new TypeError("boom") })).toEqual({ error: { name: "TypeError", message: "boom" } });
  });
});
