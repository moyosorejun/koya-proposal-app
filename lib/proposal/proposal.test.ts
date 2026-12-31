import { describe, expect, it } from "vitest";
import { parseMarkdown } from "@/lib/markdown";
import { contentFingerprint } from "./fingerprint";
import { fillPlaceholders, formatCallDate } from "./placeholders";
import { canApprove, canEdit, canGenerate, canRequestChanges, canSend, canSubmit, changesUnanswered, type Actor } from "./rules";
import { DOCUMENT_LAYOUT, findNeedsInput, SECTION_KEYS } from "./sections";

const sales: Actor = { id: "s1", role: "salesperson" };
const otherSales: Actor = { id: "s2", role: "salesperson" };
const approver: Actor = { id: "a1", role: "approver" };
const own = (status: Parameters<typeof canEdit>[1]["status"]) => ({ status, createdBy: "s1" });

describe("sections", () => {
  it("renders all 7 stored sections exactly once in the 6 numbered headings (D26)", () => {
    const keys = DOCUMENT_LAYOUT.flatMap((s) => s.parts.map((p) => p.key));
    expect(keys).toEqual([...SECTION_KEYS]);
    expect(DOCUMENT_LAYOUT.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("finds [Needs input] markers", () => {
    expect(findNeedsInput("Price: [Needs input: pricing]. Start [Needs input:  start date ]")).toEqual(["pricing", "start date"]);
    expect(findNeedsInput("All complete.")).toEqual([]);
  });
});

describe("placeholders (D9, D36)", () => {
  const facts = { client_name: "Ada Obi", company_name: "Brightpath", salesperson_name: "Sam", date_of_call: "2026-12-28" };
  it("fills the four names from the intake", () => {
    expect(fillPlaceholders("Hello {{client_name}} at {{ company_name }}, from {{salesperson_name}} on {{date_of_call}}.", facts)).toBe(
      "Hello Ada Obi at Brightpath, from Sam on 28 December 2026.",
    );
  });
  it("leaves unknown placeholders visible", () => {
    expect(fillPlaceholders("{{budget}}", facts)).toBe("{{budget}}");
  });
  it("formats dates in British style", () => {
    expect(formatCallDate("2026-01-05")).toBe("5 January 2026");
  });
});

describe("contentFingerprint", () => {
  const base = SECTION_KEYS.map((key) => ({ key, content: `${key} text` }));
  it("is stable regardless of row order", () => {
    expect(contentFingerprint([...base].reverse())).toBe(contentFingerprint(base));
  });
  it("changes when any section changes (A8, E31)", () => {
    const changed = base.map((s) => (s.key === "pricing" ? { ...s, content: "pricing text." } : s));
    expect(contentFingerprint(changed)).not.toBe(contentFingerprint(base));
  });
  it("changes when text moves between sections", () => {
    const a = [{ key: "introduction", content: "ab" }, { key: "project_scope", content: "c" }];
    const b = [{ key: "introduction", content: "a" }, { key: "project_scope", content: "bc" }];
    expect(contentFingerprint(a)).not.toBe(contentFingerprint(b));
  });
});

describe("rules", () => {
  it("generate is locked while generating (E14) and allowed again after a failure", () => {
    expect(canGenerate(sales, own("draft"))).toBeNull();
    expect(canGenerate(sales, own("generating"))).toMatch(/already being generated/);
    expect(canGenerate(sales, own("generation_failed"))).toBeNull();
    expect(canGenerate(otherSales, own("draft"))).toMatch(/owner/);
  });

  it("edit is allowed for the owner and approvers, refused once sent", () => {
    expect(canEdit(sales, own("in_review"))).toBeNull();
    expect(canEdit(approver, own("pending_approval"))).toBeNull();
    expect(canEdit(otherSales, own("in_review"))).toMatch(/owner/);
    expect(canEdit(sales, own("sent"))).toMatch(/sent/);
    expect(canEdit(sales, own("sending"))).toMatch(/Sending/);
  });

  it("submit is refused while gaps remain (A5)", () => {
    expect(canSubmit(sales, own("in_review"), 0)).toBeNull();
    expect(canSubmit(sales, own("in_review"), 2)).toBe("Fill 2 gaps marked [Needs input] first.");
    expect(canSubmit(approver, own("in_review"), 0)).toMatch(/owns/);
  });

  it("a salesperson can never approve, and nobody approves their own proposal (A2, E23)", () => {
    expect(canApprove(sales, own("pending_approval"))).toMatch(/Only an approver/);
    expect(canApprove({ id: "s1", role: "approver" }, own("pending_approval"))).toMatch(/another approver/);
    expect(canApprove(approver, own("pending_approval"))).toBeNull();
    expect(canApprove(approver, own("in_review"))).toMatch(/waiting/);
  });

  it("request changes is for approvers on a waiting proposal (A16, E24)", () => {
    expect(canRequestChanges(approver, own("pending_approval"))).toBeNull();
    expect(canRequestChanges(sales, own("pending_approval"))).toMatch(/Only an approver/);
  });

  it("send is locked until approved, then open to the owner or an approver (D1, E22)", () => {
    for (const status of ["draft", "in_review", "pending_approval", "generation_failed"] as const) {
      expect(canSend(sales, own(status))).toBe("Send is locked until an approver signs off.");
    }
    expect(canSend(sales, own("approved"))).toBeNull();
    expect(canSend(approver, own("approved"))).toBeNull();
    expect(canSend(sales, own("send_failed"))).toBeNull();
    expect(canSend(otherSales, own("approved"))).toMatch(/owner/);
    expect(canSend(sales, own("sent"))).toMatch(/Already sent/);
  });
});

describe("parseMarkdown", () => {
  it("reads paragraphs, lists, headings, bold and gap markers", () => {
    const blocks = parseMarkdown("Intro line one\nline two\n\n- **Search** for 3 engineers\n- Onboarding\n\n1. First\n2. Second\n\n### Notes\nPrice [Needs input: pricing].");
    expect(blocks.map((b) => b.type)).toEqual(["paragraph", "list", "list", "heading", "paragraph"]);
    expect(blocks[0]).toEqual({ type: "paragraph", inlines: [{ type: "text", text: "Intro line one line two" }] });
    const bullets = blocks[1];
    expect(bullets.type === "list" && !bullets.ordered && bullets.items[0][0]).toEqual({ type: "bold", text: "Search" });
    expect(blocks[2].type === "list" && blocks[2].ordered).toBe(true);
    const last = blocks[4];
    expect(last.type === "paragraph" && last.inlines.some((i) => i.type === "gap")).toBe(true);
  });

  it("never returns HTML: tags stay as plain text", () => {
    const blocks = parseMarkdown("<script>alert(1)</script>");
    expect(blocks).toEqual([{ type: "paragraph", inlines: [{ type: "text", text: "<script>alert(1)</script>" }] }]);
  });
});

describe("resubmitting after changes were requested (31 Dec side-panel finding)", () => {
  const comment = "2026-12-31T01:00:00.000+00:00";
  it("is blocked until a section changed after the comment", () => {
    expect(changesUnanswered(comment, ["2026-12-31T00:10:00+00:00", "2026-12-31T00:59:59+00:00"])).toBe(true);
    expect(changesUnanswered(comment, ["2026-12-31T00:10:00+00:00", "2026-12-31T01:00:01+00:00"])).toBe(false);
    expect(changesUnanswered(comment, [comment])).toBe(true);
  });

  it("does not block when nobody asked for changes, or the date is unreadable", () => {
    expect(changesUnanswered(null, ["2026-12-31T00:10:00+00:00"])).toBe(false);
    expect(changesUnanswered("not a date", ["2026-12-31T00:10:00+00:00"])).toBe(false);
  });

  it("gives the salesperson the reason, after gaps", () => {
    const sales: Actor = { id: "s1", role: "salesperson" };
    const facts = { status: "in_review" as const, createdBy: "s1" };
    expect(canSubmit(sales, facts, 0, true)).toBe("Edit the proposal to answer the approver's comment, then resubmit.");
    expect(canSubmit(sales, facts, 1, true)).toMatch(/Fill 1 gap/);
    expect(canSubmit(sales, facts, 0, false)).toBeNull();
  });
});

describe("[Needs input] markers in any capitalisation (audit L8)", () => {
  it("are found, so they still block submit and approval", () => {
    expect(findNeedsInput("Fee: [needs input: rate]. Start: [NEEDS INPUT: date] and [Needs Input:x]")).toEqual(["rate", "date", "x"]);
  });
  it("are highlighted as gaps in the document", () => {
    const [p] = parseMarkdown("Fee is [needs input: rate].");
    expect(p.type === "paragraph" && p.inlines.some((i) => i.type === "gap" && i.text === "[needs input: rate]")).toBe(true);
  });
});

describe("gap answers (D43)", () => {
  it("lists each marker with what it asks for", async () => {
    const { gapMarkers } = await import("./sections");
    expect(gapMarkers("Fee: [Needs input: price]. Start: [needs input:  date ]")).toEqual([
      { raw: "[Needs input: price]", what: "price", index: 5 },
      { raw: "[needs input:  date ]", what: "date", index: 34 },
    ]);
  });

  it("replaces only the marker at that place, and refuses a stale one", async () => {
    const { answerMarker } = await import("./sections");
    const text = "A [Needs input: x] and B [Needs input: x].";
    expect(answerMarker(text, { raw: "[Needs input: x]", index: 25 }, "£9,000")).toBe("A [Needs input: x] and B £9,000.");
    expect(answerMarker(text, { raw: "[Needs input: x]", index: 3 }, "£9,000")).toBeNull();
  });
});

describe("revise with Claude is refused while waiting, sending or sent (E43)", () => {
  it("names the reason for each locked status, and allows editable ones", async () => {
    const { canRegenerate } = await import("./rules");
    const owner = { id: "s1", role: "salesperson" as const };
    const at = (status: string) => canRegenerate(owner, { status: status as never, createdBy: "s1" });
    expect(at("pending_approval")).toMatch(/waiting for approval/);
    expect(at("sending")).toMatch(/Sending is in progress/);
    expect(at("sent")).toMatch(/has been sent/);
    expect(at("generating")).toMatch(/finish generating/);
    expect(at("in_review")).toBeNull();
    expect(at("approved")).toBeNull();
    expect(at("send_failed")).toBeNull();
  });
});
