// TEST MODE (A22, D2, E42, D56): an admin "arms" one forced failure so a failure path can be shown
// live (PRD test 7). It affects only the next matching action, expires after 15 minutes, never
// touches a real key, and both the arming and the use are logged. The failure it causes goes
// through the same code path as the real failure, so what you see is what a real outage does.
import { logEvent } from "@/lib/events";

export const TEST_KINDS = [
  "ai_generate",
  "ai_regenerate",
  "ai_fill",
  "smtp",
  "smtp_uncertain",
  "pdf",
  "db_save",
  "approval",
  "logging",
  "auth",
  "stuck",
] as const;
export type TestKind = (typeof TEST_KINDS)[number];

export const isTestKind = (v: unknown): v is TestKind => typeof v === "string" && (TEST_KINDS as readonly string[]).includes(v);

/** What each switch does, in the words the Health page and the banner use. */
export const TEST_KIND_LABELS: Record<TestKind, { title: string; next: string }> = {
  ai_generate: { title: "Claude fails on Generate", next: "Generate" },
  ai_regenerate: { title: "Claude fails on Revise", next: "Revise with Claude" },
  ai_fill: { title: "Claude fails on Fill from document", next: "Fill from document" },
  smtp: { title: "Email fails before sending", next: "Send" },
  smtp_uncertain: { title: "Email may have gone (timeout after sending)", next: "Send" },
  pdf: { title: "PDF cannot be created", next: "Send" },
  db_save: { title: "Database save fails after Claude wrote the draft", next: "Generate" },
  approval: { title: "Approval cannot be saved", next: "Approve" },
  logging: { title: "Activity log cannot be written", next: "logged step" },
  auth: { title: "Sign-in service unreachable", next: "admin sign-in" },
  stuck: { title: "Generation stops as if the server was killed", next: "Generate" },
};

/** What arming each switch costs and does, shown beside it on the Health page. */
export const TEST_KIND_NOTES: Record<TestKind, string> = {
  ai_generate: "The next Generate or Retry fails as if Claude were down (3 tries, then a clear message). Claude is never called: no cost.",
  ai_regenerate: "The next Revise with Claude fails; the section keeps its text. Claude is never called: no cost.",
  ai_fill: "The next Fill from document fails; the form keeps what was typed. Claude is never called: no cost.",
  smtp: "The next Send is refused by the email server before sending. No email goes out; Retry is safe.",
  smtp_uncertain: "The next Send times out after handing the email over. No email goes out, but the app must treat it as maybe sent.",
  pdf: "The next Send fails while building the PDF, before any email. No email goes out.",
  db_save: "The next Generate gets a real draft from Claude (normal cost, a few cents), then the save fails, so Recover draft can be shown.",
  approval: "The next Approve cannot be saved. The proposal stays waiting for approval.",
  logging: "The next logged step's Activity entry cannot be written. The step itself still runs and says logging failed.",
  auth: "Your own next sign-in is told the sign-in service cannot be reached. Other people sign in normally.",
  stuck: "The next Generate stops as if the server was killed. Reload the page to see the stuck check repair it. No cost.",
};

/** Thrown (or returned) by an injection point; carries the shape of the real failure it imitates. */
export class TestModeFailure extends Error {
  constructor(
    readonly kind: TestKind,
    message: string,
    readonly fields: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "TestModeFailure";
    Object.assign(this, fields);
  }
}

// Minimal structural type: works with the Supabase client and with the fake one in tests.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = { from: (table: string) => any };

export type ArmedFlag = { id: string; failure_kind: TestKind; armed_at: string; expires_at: string; armed_by: string };

/** The flags armed right now (not used, not cancelled, not expired). Admin client only. */
export async function armedFlags(db: Db): Promise<ArmedFlag[]> {
  const { data, error } = await db
    .from("test_mode_flags")
    .select("id, failure_kind, armed_at, expires_at, armed_by")
    .is("consumed_at", null)
    .is("cancelled_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("armed_at");
  if (error) throw new Error("TEST MODE flags could not be read.");
  return ((data ?? []) as ArmedFlag[]).filter((f) => isTestKind(f.failure_kind));
}

/**
 * Uses the armed flag of this kind, if there is one, in one conditional update, so two actions can
 * never both take it. Returns true when this action must fail. Any database problem here returns
 * false: TEST MODE must never break a real action by accident.
 */
export async function takeFlag(db: Db, kind: TestKind, ctx: { proposalId: string | null; actorId: string | null }): Promise<boolean> {
  try {
    const { data, error } = await db
      .from("test_mode_flags")
      .update({ consumed_at: new Date().toISOString(), consumed_by_proposal_id: ctx.proposalId })
      .eq("failure_kind", kind)
      .is("consumed_at", null)
      .is("cancelled_at", null)
      .gt("expires_at", new Date().toISOString())
      .select("id");
    if (error || !Array.isArray(data) || data.length === 0) return false;
    await logEvent({
      type: "test_mode_used",
      status: "info",
      message: `TEST MODE: "${TEST_KIND_LABELS[kind].title}" was forced on this ${TEST_KIND_LABELS[kind].next}. The next one works normally.${kind.startsWith("ai_") ? " Claude was not contacted, so this cost $0." : ""}`,
      proposalId: ctx.proposalId,
      actorId: ctx.actorId,
      detail: { kind },
    });
    return true;
  } catch {
    return false;
  }
}

export type TestModeResult = { ok: true; message: string } | { ok: false; message: string };

/** Arms one forced failure. Caller must have checked the user is an admin. */
export async function armFlag(db: Db, kind: TestKind, adminId: string, adminName: string): Promise<TestModeResult> {
  // An expired, never-used flag still holds the "one armed per kind" slot: close it first.
  await db.from("test_mode_flags").update({ cancelled_at: new Date().toISOString() }).eq("failure_kind", kind).is("consumed_at", null).is("cancelled_at", null).lte("expires_at", new Date().toISOString());
  const { error } = await db.from("test_mode_flags").insert({ failure_kind: kind, armed_by: adminId }).select("id").single();
  if (error) {
    const already = String(error.code ?? "") === "23505";
    return { ok: false, message: already ? "That failure is already armed." : "TEST MODE could not be armed (database error). Try again." };
  }
  await logEvent({ type: "test_mode_armed", status: "info", message: `${adminName} armed TEST MODE: "${TEST_KIND_LABELS[kind].title}" (next ${TEST_KIND_LABELS[kind].next} only, 15 minutes).`, actorId: adminId, detail: { kind } });
  return { ok: true, message: `Armed: the next ${TEST_KIND_LABELS[kind].next} will fail` };
}

export async function cancelFlag(db: Db, kind: TestKind, adminId: string, adminName: string): Promise<TestModeResult> {
  const { data, error } = await db.from("test_mode_flags").update({ cancelled_at: new Date().toISOString() }).eq("failure_kind", kind).is("consumed_at", null).is("cancelled_at", null).select("id");
  if (error) return { ok: false, message: "TEST MODE could not be cancelled (database error). Try again." };
  if (!Array.isArray(data) || data.length === 0) return { ok: true, message: "Nothing was armed." };
  await logEvent({ type: "test_mode_cancelled", status: "info", message: `${adminName} cancelled TEST MODE: "${TEST_KIND_LABELS[kind].title}".`, actorId: adminId, detail: { kind } });
  return { ok: true, message: "TEST MODE cancelled" };
}
