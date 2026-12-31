import { describe, expect, it } from "vitest";
import { signInFailure } from "./sign-in-failure";

describe("signInFailure (a rate limit is not a wrong password)", () => {
  it.each([
    [400, "invalid_credentials", "invalid_credentials"],
    [400, undefined, "invalid_credentials"],
    [429, undefined, "rate_limited"],
    [400, "over_request_rate_limit", "rate_limited"],
    [400, "email_not_confirmed", "not_confirmed"],
    [400, "user_banned", "blocked"],
    [503, undefined, "auth_unavailable"],
  ] as const)("status %s, code %s -> %s", (status, code, expected) => {
    expect(signInFailure(status, code)).toBe(expected);
  });
});
