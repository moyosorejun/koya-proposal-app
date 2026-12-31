import { describe, expect, it } from "vitest";
import { editState, keepMine, startFromTheirs } from "./edit-guard";

describe("an open edit when someone else saves (E20, side-panel 12.1)", () => {
  const base = { version: 3, content: "Original next steps." };
  const theirs = { version: 4, content: "Original next steps. JORDAN" };
  const mine = "Original next steps. ADA";

  it("before anyone else saves: Save is allowed and checks against the version opened", () => {
    expect(editState(base, { version: 3, content: base.content }, mine)).toEqual({ dirty: true, stale: false, canSave: true, versionToSend: 3 });
  });

  it("after the page refreshes to their newer version: Save is paused and would still send v3 (refused by the server)", () => {
    const s = editState(base, theirs, mine);
    expect(s.stale).toBe(true);
    expect(s.canSave).toBe(false);
    expect(s.versionToSend).toBe(3);
  });

  it("the second Save cannot carry the refreshed version under the old text (the bug)", () => {
    // Before the fix the form sent the page's version (4) with Ada's text, so the server accepted it.
    expect(editState(base, theirs, mine).versionToSend).not.toBe(theirs.version);
  });

  it("Save mine over theirs: a knowing overwrite, sent against v4, text unchanged", () => {
    const next = keepMine(base, theirs);
    expect(editState(next, theirs, mine)).toEqual({ dirty: true, stale: false, canSave: true, versionToSend: 4 });
  });

  it("Start from their version: the box holds theirs, nothing to save until changed", () => {
    const next = startFromTheirs(theirs);
    expect(editState(next, theirs, theirs.content)).toMatchObject({ dirty: false, stale: false, canSave: false });
  });
});
