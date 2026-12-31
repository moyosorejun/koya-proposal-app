import { describe, expect, it } from "vitest";
import { isAuthOutage, signInFailure } from "./sign-in-failure";

describe("signInFailure (a rate limit is not a wrong password)", () => {
  it.each([
    [400, "invalid_credentials", "invalid_credentials"],
    [400, undefined, "invalid_credentials"],
    [429, undefined, "rate_limited"],
    [400, "over_request_rate_limit", "rate_limited"],
    [400, "email_not_confirmed", "not_confirmed"],
    [400, "user_banned", "blocked"],
    [503, undefined, "auth_unavailable"],
    // No answer at all (network, timeout): before Phase 4a this said "incorrect password".
    [0, undefined, "auth_unavailable"],
  ] as const)("status %s, code %s -> %s", (status, code, expected) => {
    expect(signInFailure(status, code)).toBe(expected);
  });
});

describe("isAuthOutage (an outage is never shown as signed out)", () => {
  it("is true for no answer, a 5xx and supabase-js's retryable fetch error", () => {
    expect(isAuthOutage({ name: "AuthRetryableFetchError", status: 0 })).toBe(true);
    expect(isAuthOutage({ name: "AuthApiError", status: 503 })).toBe(true);
    expect(isAuthOutage({ status: 0 })).toBe(true);
  });

  it("is false for a real refusal or nothing", () => {
    expect(isAuthOutage({ name: "AuthApiError", status: 400 })).toBe(false);
    expect(isAuthOutage({ name: "AuthInvalidJwtError", status: 401 })).toBe(false);
    expect(isAuthOutage(null)).toBe(false);
  });
});
