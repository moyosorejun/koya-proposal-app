import { describe, expect, it } from "vitest";
import { activeHref, navItemsFor } from "./nav-items";

const items = navItemsFor({ isAdmin: true }, { approvals: 2 });

describe("activeHref (exactly one sidebar link is highlighted)", () => {
  it("highlights Proposals on the list, a proposal and the new form", () => {
    for (const path of ["/proposals", "/proposals/abc", "/proposals/new"]) {
      expect(activeHref(items, path, null)).toBe("/proposals");
    }
  });

  it("highlights only Approvals on the awaiting tab", () => {
    expect(activeHref(items, "/proposals", "awaiting")).toBe("/proposals?tab=awaiting");
  });

  it("keeps Proposals for the other tabs, and nothing for unknown pages", () => {
    expect(activeHref(items, "/proposals", "sent")).toBe("/proposals");
    expect(activeHref(items, "/ui-kit", null)).toBeNull();
    expect(activeHref(items, null, null)).toBeNull();
  });

  it("never returns a value that matches two links", () => {
    for (const [path, tab] of [["/proposals", null], ["/proposals", "awaiting"], ["/proposals/x", "awaiting"]] as const) {
      const active = activeHref(items, path, tab);
      expect(items.filter((i) => i.href === active).length).toBeLessThanOrEqual(1);
    }
  });
});
