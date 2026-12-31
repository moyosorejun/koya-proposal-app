import { describe, expect, it } from "vitest";
import { greeting, relativeTime } from "./proposal/dashboard";
import { DEFAULT_TIME_ZONE, safeTimeZone } from "./time-zone";

describe("viewer time zone", () => {
  it("accepts real zones and falls back to London for anything else", () => {
    expect(safeTimeZone("Africa/Lagos")).toBe("Africa/Lagos");
    expect(safeTimeZone("America/Argentina/Buenos_Aires")).toBe("America/Argentina/Buenos_Aires");
    for (const bad of [null, undefined, "", "Mars/Olympus", "x".repeat(80), "Europe/London; Path=/", "<script>"]) {
      expect(safeTimeZone(bad)).toBe(DEFAULT_TIME_ZONE);
    }
  });

  it("greets by the viewer's hour: 00:30 in Lagos is morning, while London is still evening", () => {
    const now = new Date("2026-12-30T23:30:00Z");
    expect(greeting(now, "Africa/Lagos")).toBe("Good morning");
    expect(greeting(now, "Europe/London")).toBe("Good evening");
    expect(greeting(now)).toBe("Good evening");
  });

  it("shows older dates on the viewer's calendar day", () => {
    const now = new Date("2027-01-20T12:00:00Z");
    expect(relativeTime("2026-12-30T23:30:00Z", now, "Africa/Lagos")).toBe("31 Dec");
    expect(relativeTime("2026-12-30T23:30:00Z", now, "Europe/London")).toBe("30 Dec");
  });
});
