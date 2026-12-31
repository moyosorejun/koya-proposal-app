import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/email/send", () => ({ sendMail: vi.fn() }));
vi.mock("@/lib/events", () => ({ logEvent: vi.fn(async () => ({ logged: true })) }));

import { sendMail } from "@/lib/email/send";
import { logEvent } from "@/lib/events";
import type { Db } from "@/lib/proposal/service";
import { isAllowedRecipient, notify } from "./notify";

const P = { id: "p1", company_name: "Acme", client_name: "Dana", created_by: "owner" };
const EMAILS: Record<string, string> = { owner: "koyaops+jordan@gmail.com", a1: "koyaops+ada@gmail.com", a2: "real.person@company.com", self: "koyaops+self@gmail.com" };

function db(approvers: string[] = ["a1"], opts: { approversDown?: boolean } = {}) {
  return {
    from: () => {
      const b: Record<string, unknown> = {};
      b.select = () => b;
      b.eq = () => b;
      b.then = (ok: (v: unknown) => unknown) =>
        Promise.resolve(opts.approversDown ? { data: null, error: { message: "timeout" } } : { data: approvers.map((id) => ({ id })), error: null }).then(ok);
      return b;
    },
    auth: { admin: { getUserById: async (id: string) => ({ data: { user: { email: EMAILS[id] } }, error: null }) } },
  } as unknown as Db;
}
const events = () => vi.mocked(logEvent).mock.calls.map((c) => c[0]);
const base = { appBaseUrl: "https://app.test" };

beforeEach(() => {
  vi.mocked(sendMail).mockReset();
  vi.mocked(logEvent).mockClear();
  vi.mocked(sendMail).mockResolvedValue({ ok: true, messageId: "m", attempts: 1 });
});

describe("internal notifications (A24, E46)", () => {
  it("submit emails each approver, never the person who submitted, with a link", async () => {
    const r = await notify(db(["a1", "owner"]), "submitted", P, { ...base, actorId: "owner", actorName: "Jordan" });
    expect(r).toEqual({ sent: 1, failed: 0, skipped: 0 });
    const msg = vi.mocked(sendMail).mock.calls[0][0];
    expect(msg.to).toBe("koyaops+ada@gmail.com");
    expect(msg.subject).toBe("Approval needed: proposal for Acme");
    expect(msg.text).toContain("https://app.test/proposals/p1");
    expect(events().find((e) => e.type === "notification_sent")?.proposalId).toBe("p1");
  });

  it("approve emails the owner", async () => {
    await notify(db(), "approved", P, { ...base, actorId: "a1", actorName: "Ada" });
    expect(vi.mocked(sendMail).mock.calls[0][0]).toMatchObject({ to: "koyaops+jordan@gmail.com", subject: "Approved: proposal for Acme" });
  });

  it("does not email the owner about their own action", async () => {
    const r = await notify(db(), "approved", P, { ...base, actorId: "owner" });
    expect(r.sent).toBe(0);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("never emails an address outside koyaops+, and logs the skip", async () => {
    const r = await notify(db(["a2"]), "submitted", P, { ...base, actorId: "owner" });
    expect(r.skipped).toBe(1);
    expect(sendMail).not.toHaveBeenCalled();
    expect(events().map((e) => e.type)).toContain("notification_skipped");
  });

  it("a failed email is logged as notification_failed and does not throw (E46)", async () => {
    vi.mocked(sendMail).mockResolvedValue({ ok: false, outcome: "failed", code: "EAUTH", attempts: 1, message: "Gmail refused the login" });
    const r = await notify(db(), "submitted", P, { ...base, actorId: "owner" });
    expect(r.failed).toBe(1);
    const failed = events().find((e) => e.type === "notification_failed");
    expect(failed?.message).toMatch(/Gmail refused the login.*The step itself worked/);
  });

  it("a mailer that throws is caught too", async () => {
    vi.mocked(sendMail).mockRejectedValue(new Error("socket closed"));
    await expect(notify(db(), "client_viewed", P, { ...base, actorId: null })).resolves.toMatchObject({ failed: 1 });
  });

  it("approvers that cannot be read: logged, nothing thrown", async () => {
    const r = await notify(db([], { approversDown: true }), "submitted", P, { ...base, actorId: "owner" });
    expect(r.failed).toBe(1);
    expect(events()[0].type).toBe("notification_failed");
  });

  it("only koyaops+ gmail addresses are allowed", () => {
    expect(isAllowedRecipient("koyaops+client@gmail.com")).toBe(true);
    expect(isAllowedRecipient("KoyaOps+Ada@Gmail.com")).toBe(true);
    expect(isAllowedRecipient("koyaops@gmail.com")).toBe(false);
    expect(isAllowedRecipient("someone@koya.com")).toBe(false);
    expect(isAllowedRecipient("koyaops+x@gmail.com.evil.com")).toBe(false);
  });
});
