import { describe, expect, it, vi } from "vitest";
import { backoffDelay, isRetryableHttp, RetryError, withRetry } from "./retry";

const noSleep = () => Promise.resolve();
const httpError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });

describe("withRetry", () => {
  it("returns on the first try with attempts = 1", async () => {
    const fn = vi.fn().mockResolvedValue("ok");
    await expect(withRetry(fn, { sleep: noSleep })).resolves.toEqual({ value: "ok", attempts: 1 });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries a 429 and then succeeds with attempts = 2", async () => {
    const fn = vi.fn().mockRejectedValueOnce(httpError(429)).mockResolvedValueOnce("ok");
    const onAttempt = vi.fn();
    await expect(withRetry(fn, { sleep: noSleep, onAttempt })).resolves.toEqual({ value: "ok", attempts: 2 });
    expect(onAttempt).toHaveBeenCalledTimes(1);
  });

  it("does not retry a 400", async () => {
    const fn = vi.fn().mockRejectedValue(httpError(400));
    const err = await withRetry(fn, { sleep: noSleep }).catch((e) => e);
    expect(err).toBeInstanceOf(RetryError);
    expect(err.attempts).toBe(1);
    expect(err.retryable).toBe(false);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("gives up after 2 retries (3 attempts) and keeps the last error", async () => {
    const last = httpError(503);
    const fn = vi.fn().mockRejectedValueOnce(httpError(500)).mockRejectedValueOnce(httpError(529)).mockRejectedValueOnce(last);
    const err = await withRetry(fn, { sleep: noSleep }).catch((e) => e);
    expect(err).toBeInstanceOf(RetryError);
    expect(err.attempts).toBe(3);
    expect(err.lastError).toBe(last);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("waits longer before each retry (fake timers)", async () => {
    vi.useFakeTimers();
    try {
      const fn = vi.fn().mockRejectedValue(httpError(500));
      const delays: number[] = [];
      const p = withRetry(fn, {
        baseDelayMs: 100,
        random: () => 0,
        onAttempt: ({ delayMs }) => delays.push(delayMs),
      }).catch((e) => e);
      await vi.runAllTimersAsync();
      const err = await p;
      expect(err.attempts).toBe(3);
      expect(delays).toEqual([100, 200]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("backoffDelay", () => {
  it("doubles, caps, and adds at most 50% jitter", () => {
    expect(backoffDelay(1, 500, 8000, () => 0)).toBe(500);
    expect(backoffDelay(3, 500, 8000, () => 0)).toBe(2000);
    expect(backoffDelay(10, 500, 8000, () => 0)).toBe(8000);
    expect(backoffDelay(1, 500, 8000, () => 0.999)).toBeLessThanOrEqual(750);
  });
});

describe("isRetryableHttp", () => {
  it.each([408, 429, 500, 502, 503, 529])("retries status %i", (s) => {
    expect(isRetryableHttp(httpError(s))).toBe(true);
  });
  it.each([400, 401, 403, 404, 422])("does not retry status %i", (s) => {
    expect(isRetryableHttp(httpError(s))).toBe(false);
  });
  it("retries timeouts and dropped connections", () => {
    expect(isRetryableHttp(Object.assign(new Error("t"), { code: "ETIMEDOUT" }))).toBe(true);
    expect(isRetryableHttp(Object.assign(new Error("r"), { code: "ECONNRESET" }))).toBe(true);
    expect(isRetryableHttp(Object.assign(new Error("a"), { name: "AbortError" }))).toBe(true);
  });
  it("retries temporary SMTP replies but not permanent ones", () => {
    expect(isRetryableHttp({ responseCode: 421 })).toBe(true);
    expect(isRetryableHttp({ responseCode: 451 })).toBe(true);
    expect(isRetryableHttp({ responseCode: 535 })).toBe(false); // bad login: permanent
    expect(isRetryableHttp({ responseCode: 550 })).toBe(false); // mailbox refused: permanent
  });
  it("does not retry unknown values", () => {
    expect(isRetryableHttp(null)).toBe(false);
    expect(isRetryableHttp("boom")).toBe(false);
    expect(isRetryableHttp(new Error("plain"))).toBe(false);
  });
});

describe("Phase 4a: network drops and time budgets", () => {
  it("retries status 0 (no answer at all)", () => {
    expect(isRetryableHttp({ status: 0 })).toBe(true);
  });

  it("stops retrying when the next wait would pass the deadline, with the real error", async () => {
    let t = 0;
    let calls = 0;
    const p = withRetry(
      async () => {
        calls++;
        throw Object.assign(new Error("busy"), { status: 503 });
      },
      { baseDelayMs: 1000, random: () => 0, now: () => t, deadlineAt: 1500, sleep: async (ms) => void (t += ms) },
    );
    await expect(p).rejects.toMatchObject({ attempts: 2, retryable: true });
    expect(calls).toBe(2);
  });
});
