"use server";

// Health page actions. Every one checks the signed-in user AND that they are an admin first
// (CLAUDE.md rule 3): TEST MODE and the manual stuck check change data.
import { refresh, revalidatePath } from "next/cache";
import { authorizeAction } from "@/lib/auth";
import { logEvent } from "@/lib/events";
import { checkClaudeLive } from "@/lib/health";
import { runWatchdogWithHeartbeat } from "@/lib/proposal/watchdog";
import { createAdminClient } from "@/lib/supabase/admin";
import { armFlag, cancelFlag, isTestKind } from "@/lib/test-mode";

export type HealthActionState = { ok: boolean | null; message: string; at?: number };

async function admin() {
  const auth = await authorizeAction();
  if (!auth.ok) return { error: { ok: false, message: auth.message, at: Date.now() } satisfies HealthActionState };
  if (!auth.user.isAdmin) {
    await logEvent({ type: "health_refused", status: "info", message: `${auth.user.fullName} tried a Health page action without admin rights.`, actorId: auth.user.id });
    return { error: { ok: false, message: "Only an admin can do this.", at: Date.now() } satisfies HealthActionState };
  }
  return { user: auth.user };
}

function after(message: string, ok: boolean): HealthActionState {
  revalidatePath("/admin/health");
  refresh();
  return { ok, message, at: Date.now() };
}

export async function armTestModeAction(_prev: HealthActionState, formData: FormData): Promise<HealthActionState> {
  const a = await admin();
  if (a.error) return a.error;
  const kind = formData.get("kind");
  if (!isTestKind(kind)) return { ok: false, message: "Unknown TEST MODE switch.", at: Date.now() };
  const r = await armFlag(createAdminClient(), kind, a.user.id, a.user.fullName);
  return after(r.message, r.ok);
}

export async function cancelTestModeAction(_prev: HealthActionState, formData: FormData): Promise<HealthActionState> {
  const a = await admin();
  if (a.error) return a.error;
  const kind = formData.get("kind");
  if (!isTestKind(kind)) return { ok: false, message: "Unknown TEST MODE switch.", at: Date.now() };
  const r = await cancelFlag(createAdminClient(), kind, a.user.id, a.user.fullName);
  return after(r.message, r.ok);
}

/** "Run check now": the same stuck check as the daily job, recorded as a manual heartbeat. */
export async function runCheckNowAction(): Promise<HealthActionState> {
  const a = await admin();
  if (a.error) return a.error;
  try {
    const r = await runWatchdogWithHeartbeat(createAdminClient(), "manual");
    await logEvent({
      type: "watchdog_manual",
      status: r.errors.length ? "error" : "info",
      message: `${a.user.fullName} ran the stuck check: ${r.found} found, ${r.fixed} repaired${r.errors.length ? `, ${r.errors.length} errors` : ""}.`,
      actorId: a.user.id,
      detail: { found: r.found, fixed: r.fixed, errors: r.errors },
    });
    if (r.errors.length) return after(`The check ran with errors: ${r.errors[0]}`, false);
    return after(r.found ? `Found ${r.found} stuck, repaired ${r.fixed}.` : "Nothing was stuck. The run is recorded.", true);
  } catch {
    return after("The check could not run. The database may be unreachable.", false);
  }
}

/** "Check Claude now": a model lookup, no tokens, no cost. */
export async function checkClaudeNowAction(): Promise<HealthActionState> {
  const a = await admin();
  if (a.error) return a.error;
  const r = await checkClaudeLive();
  return { ok: r.state === "ok", message: r.summary, at: Date.now() };
}
