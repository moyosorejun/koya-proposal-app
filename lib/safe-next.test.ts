import { describe, expect, it } from "vitest";
import { DEFAULT_AFTER_LOGIN, safeNextPath } from "./safe-next";

describe("safeNextPath", () => {
  it("keeps a normal path on this site", () => {
    expect(safeNextPath("/proposals/abc?tab=events")).toBe("/proposals/abc?tab=events");
  });

  it.each([
    [undefined],
    [null],
    [""],
    ["proposals"],
    ["https://evil.example"],
    ["//evil.example"],
    ["/\\evil.example"],
    ["/\tevil"],
    ["/login"],
    ["/login?next=/proposals"],
  ])("falls back to the default for %j", (value) => {
    expect(safeNextPath(value)).toBe(DEFAULT_AFTER_LOGIN);
  });
});
