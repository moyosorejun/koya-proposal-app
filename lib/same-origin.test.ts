import { describe, expect, it } from "vitest";
import { sameOrigin } from "./same-origin";

const req = (headers: Record<string, string>) => ({ url: "https://koya.example/auth/sign-out", headers: new Headers(headers) });

describe("sameOrigin (sign out from our own pages only)", () => {
  it("accepts a form posted from this site", () => {
    expect(sameOrigin(req({ origin: "https://koya.example" }))).toBe(true);
  });
  it("refuses a form posted from another site", () => {
    expect(sameOrigin(req({ origin: "https://evil.example" }))).toBe(false);
  });
  it("refuses a malformed origin", () => {
    expect(sameOrigin(req({ origin: "null" }))).toBe(false);
  });
  it("without an Origin header, trusts only the browser's same-origin marker", () => {
    expect(sameOrigin(req({ "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(sameOrigin(req({ "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(sameOrigin(req({}))).toBe(false);
  });
});
