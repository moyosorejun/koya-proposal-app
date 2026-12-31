import { describe, expect, it } from "vitest";
import { addReason, commentHasSubstance, hasReason } from "./comment-reasons";

describe("Request changes: quick reasons (31 Dec side-panel findings)", () => {
  it("a quick reason on its own is not a comment", () => {
    for (const c of ["Pricing needs a change: ", "Pricing needs a change:\nScope is unclear:", "  \n ", "pricing needs a change.", ""]) {
      expect(commentHasSubstance(c)).toBe(false);
    }
  });

  it("anything written after or beside a reason counts", () => {
    expect(commentHasSubstance("Pricing needs a change: add the 12-week replacement")).toBe(true);
    expect(commentHasSubstance("Scope is unclear:\nSay which sites are included")).toBe(true);
    expect(commentHasSubstance("Fee should exclude VAT")).toBe(true);
  });

  it("adds each reason once, on its own line", () => {
    let c = addReason("", "Pricing needs a change");
    expect(c).toBe("Pricing needs a change: ");
    c = addReason(c, "Pricing needs a change");
    c = addReason(c, "Pricing needs a change");
    expect(c).toBe("Pricing needs a change: ");
    c = addReason(`${c}add VAT note`, "Scope is unclear");
    expect(c).toBe("Pricing needs a change: add VAT note\nScope is unclear: ");
    expect(hasReason(c, "Scope is unclear")).toBe(true);
    expect(hasReason(c, "Tone or wording")).toBe(false);
  });
});
