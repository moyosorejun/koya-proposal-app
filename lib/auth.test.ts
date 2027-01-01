// E26: requests without a signed-in user (or with the wrong role) are refused.
import { beforeEach, describe, expect, it, vi } from "vitest";

type Profile = { full_name: string; role: string; is_admin: boolean } | null;
const fake = vi.hoisted(() => ({
  claims: null as { sub: string; email?: string } | null,
  profile: null as Profile,
  profileError: null as { message: string } | null,
  claimsError: null as { name: string; status: number } | null,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: fake.claims ? { claims: fake.claims } : null, error: fake.claimsError }) },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: fake.profile, error: fake.profileError }) }),
      }),
    }),
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));

const { authorizeAction, requireUser, requireAdmin, MESSAGES } = await import("./auth");
const { isPublicPath } = await import("./supabase/proxy");

const salesperson: Profile = { full_name: "Jordan Ellis", role: "salesperson", is_admin: false };

beforeEach(() => {
  fake.claims = null;
  fake.profile = null;
  fake.profileError = null;
  fake.claimsError = null;
});

describe("authorizeAction (server actions and routes)", () => {
  it("refuses a request with no session: 401", async () => {
    expect(await authorizeAction()).toEqual({ ok: false, code: 401, message: MESSAGES.signedOut });
  });

  it("an Auth outage answers 503 'cannot be reached', never 'session ended' (Phase 4a)", async () => {
    fake.claimsError = { name: "AuthRetryableFetchError", status: 0 };
    expect(await authorizeAction()).toEqual({ ok: false, code: 503, message: MESSAGES.authUnavailable });
    await expect(requireUser()).rejects.toThrow("REDIRECT /login?reason=auth_unavailable");
  });

  it("an invalid token is still 'signed out'", async () => {
    fake.claimsError = { name: "AuthInvalidJwtError", status: 401 };
    expect(await authorizeAction()).toMatchObject({ code: 401 });
  });

  it("refuses a signed-in user with no profile: 403", async () => {
    fake.claims = { sub: "u1", email: "old@week2.test" };
    expect(await authorizeAction()).toEqual({ ok: false, code: 403, message: MESSAGES.noProfile });
  });

  it("refuses the wrong role: 403", async () => {
    fake.claims = { sub: "u1" };
    fake.profile = salesperson;
    expect(await authorizeAction({ roles: ["approver"] })).toMatchObject({ ok: false, code: 403 });
  });

  it("refuses a non-admin for admin actions: 403", async () => {
    fake.claims = { sub: "u1" };
    fake.profile = salesperson;
    expect(await authorizeAction({ admin: true })).toMatchObject({ ok: false, code: 403 });
  });

  it("allows the right user and returns who they are", async () => {
    fake.claims = { sub: "u1", email: "sales@koya.test" };
    fake.profile = salesperson;
    expect(await authorizeAction({ roles: ["salesperson", "approver"] })).toEqual({
      ok: true,
      user: { id: "u1", email: "sales@koya.test", fullName: "Jordan Ellis", role: "salesperson", isAdmin: false },
    });
  });

  it("does not treat a database error as signed out (it throws so the page shows an error)", async () => {
    fake.claims = { sub: "u1" };
    fake.profileError = { message: "connection refused" };
    await expect(authorizeAction()).rejects.toThrow("Could not load your profile");
  });
});

describe("page guards", () => {
  it("send a signed-out visitor to /login", async () => {
    await expect(requireUser()).rejects.toThrow("REDIRECT /login");
  });

  it("send a user without a profile to the no-access page", async () => {
    fake.claims = { sub: "u1" };
    await expect(requireUser()).rejects.toThrow("REDIRECT /no-access?reason=setup");
  });

  it("keep non-admins out of admin pages (sent to their own home)", async () => {
    fake.claims = { sub: "u1" };
    fake.profile = salesperson;
    await expect(requireAdmin()).rejects.toThrow("REDIRECT /proposals");
  });
});

describe("isPublicPath (proxy)", () => {
  it.each([
    ["/login", true],
    ["/p/abc123", true],
    ["/proposals", false],
    ["/", false],
    ["/admin/health", false],
    ["/loginx", false],
    ["/px", false],
    ["/auth/sign-out", true],
    ["/auth/sign-outx", false],
    ["/api/cron/watchdog", true],
    ["/api/cron/watchdogx", false],
    ["/api/cron", false],
    ["/api/cron/other", false],
  ])("%s -> %s", (path, expected) => {
    expect(isPublicPath(path)).toBe(expected);
  });
});
