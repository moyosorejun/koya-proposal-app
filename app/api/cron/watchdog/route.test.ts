import { beforeEach, describe, expect, it, vi } from "vitest";

let recentRefusals = 0;
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => {
      const b: Record<string, unknown> = {};
      b.select = () => b;
      b.eq = () => b;
      b.gte = () => Promise.resolve({ count: recentRefusals, error: null });
      return b;
    },
  }),
}));
vi.mock("@/lib/events", () => ({ logEvent: vi.fn(async () => ({ logged: true })) }));
vi.mock("@/lib/env", () => ({ cronEnv: () => ({ CRON_SECRET: "s".repeat(40) }) }));
vi.mock("@/lib/proposal/watchdog", () => ({ runWatchdogWithHeartbeat: vi.fn(async () => ({ errors: [], found: 0, fixed: 0, heartbeat: true })) }));

import { logEvent } from "@/lib/events";
import { GET } from "./route";

const call = (auth?: string) => GET(new Request("https://app.test/api/cron/watchdog", { headers: auth ? { authorization: auth } : {} }) as never);

beforeEach(() => {
  vi.mocked(logEvent).mockClear();
  recentRefusals = 0;
});

describe("daily check route: refusals (D23, D60)", () => {
  it("refuses a call without the secret (401) and logs the first refusal", async () => {
    const res = await call();
    expect(res.status).toBe(401);
    expect(vi.mocked(logEvent).mock.calls[0][0].type).toBe("cron_refused");
  });

  it("still refuses, but does not log again, when a refusal was logged this hour", async () => {
    recentRefusals = 1;
    const res = await call("Bearer wrong");
    expect(res.status).toBe(401);
    expect(logEvent).not.toHaveBeenCalled();
  });

  it("runs the check with the right secret", async () => {
    const res = await call(`Bearer ${"s".repeat(40)}`);
    expect(res.status).toBe(200);
  });
});
