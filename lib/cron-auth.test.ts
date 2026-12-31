import { describe, expect, it } from "vitest";
import { checkCronAuth } from "./cron-auth";

const SECRET = "a".repeat(64);

describe("daily job secret (row 16)", () => {
  it("lets in only the exact Bearer secret", () => {
    expect(checkCronAuth(`Bearer ${SECRET}`, SECRET)).toBe("ok");
  });

  it("refuses no header, another scheme, a wrong secret, a prefix and a longer guess", () => {
    expect(checkCronAuth(null, SECRET)).toBe("refused");
    expect(checkCronAuth(`Basic ${SECRET}`, SECRET)).toBe("refused");
    expect(checkCronAuth(`Bearer ${"b".repeat(64)}`, SECRET)).toBe("refused");
    expect(checkCronAuth(`Bearer ${SECRET.slice(0, 20)}`, SECRET)).toBe("refused");
    expect(checkCronAuth(`Bearer ${SECRET}x`, SECRET)).toBe("refused");
    expect(checkCronAuth("Bearer ", SECRET)).toBe("refused");
  });

  it("lets nobody in when no secret is configured, even with an empty Bearer", () => {
    expect(checkCronAuth("Bearer ", undefined)).toBe("not_configured");
    expect(checkCronAuth("Bearer undefined", undefined)).toBe("not_configured");
    expect(checkCronAuth("Bearer short", "short")).toBe("not_configured");
  });
});
