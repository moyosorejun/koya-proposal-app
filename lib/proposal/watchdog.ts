// The stuck check (A20, E41): finds proposals left part-way by a crash or a function the host stopped
// (Vercel Hobby ends a function at 300 s), and moves each one to a state the normal buttons handle.
//
// - "generating" for over 10 minutes -> generation_failed ("Timed out, please retry").
// - "sending" for over 10 minutes:
//     its latest delivery is "sent" -> the email went, so the proposal becomes sent;
//     otherwise -> send_failed, and the open delivery becomes "uncertain", so the existing
//     "I checked the Sent folder" tick box is needed before Retry (no double email).
// - Section locks older than the lock lifetime are cleared (they are already ignored; this tidies up).
//
// Every update is conditional on the state it found, so two runs at once never collide.
// It runs on proposal page load (that proposal only), on dashboard load, from the daily job and from
// "Run check now" on the Health page. Only the daily job and the button write a heartbeat.
import "server-only";
import { logEvent } from "@/lib/events";
import { LINK_LIFETIME_DAYS, LOCK_STALE_MS, type Db } from "./service";

export const STUCK_AFTER_MS = 10 * 60 * 1000;

export type WatchdogSource = "page" | "dashboard" | "cron" | "manual";
export type WatchdogReport = { found: number; fixed: number; errors: string[] };

const TIMED_OUT_GENERATE = "Timed out, please retry. The draft did not finish (the server stopped part-way). Nothing was saved; click Retry generation.";
const TIMED_OUT_SEND =
  "The send stopped part-way (the server was stopped). The email may have gone out: check the koyaops Sent folder, then click Retry send and tick the confirmation.";

type StuckRow = { id: string; status: "generating" | "sending"; status_changed_at: string; approved_fingerprint: string | null };

export async function recoverStuck(db: Db, opts: { source: WatchdogSource; proposalId?: string; now?: Date }): Promise<WatchdogReport> {
  const now = opts.now ?? new Date();
  const cutoff = new Date(now.getTime() - STUCK_AFTER_MS).toISOString();
  const report: WatchdogReport = { found: 0, fixed: 0, errors: [] };

  let query = db.from("proposals").select("id, status, status_changed_at, approved_fingerprint").in("status", ["generating", "sending"]).lt("status_changed_at", cutoff);
  if (opts.proposalId) query = query.eq("id", opts.proposalId);
  const { data, error } = await query.limit(50);
  if (error) {
    report.errors.push(`Could not look for stuck proposals: ${error.message}`);
    return report;
  }
  const stuck = (data ?? []) as StuckRow[];
  report.found = stuck.length;

  for (const p of stuck) {
    try {
      const fixed = p.status === "generating" ? await failGeneration(db, p, cutoff) : await settleSend(db, p, cutoff, now);
      if (fixed) {
        report.fixed += 1;
        const minutes = Math.round((now.getTime() - Date.parse(p.status_changed_at)) / 60000);
        await logEvent({
          type: "stuck_timeout",
          status: "error",
          message: `The stuck check found this proposal in "${p.status}" for ${minutes} minutes and ${fixed}.`,
          proposalId: p.id,
          detail: { previous_status: p.status, minutes, source: opts.source, outcome: fixed },
        });
      }
    } catch (err) {
      report.errors.push(`${p.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Stale section locks: only in the wide runs, never on a single page load.
  if (!opts.proposalId) {
    const lockCutoff = new Date(now.getTime() - LOCK_STALE_MS).toISOString();
    const { error: lockError } = await db.from("proposal_sections").update({ locked_at: null }).lt("locked_at", lockCutoff).select("id");
    if (lockError) report.errors.push(`Could not clear stale section locks: ${lockError.message}`);
  }
  return report;
}

async function failGeneration(db: Db, p: StuckRow, cutoff: string): Promise<string | null> {
  const { data, error } = await db
    .from("proposals")
    .update({ status: "generation_failed", last_error: TIMED_OUT_GENERATE })
    .eq("id", p.id)
    .eq("status", "generating")
    .lt("status_changed_at", cutoff)
    .select("id");
  if (error) throw new Error(error.message);
  return data && data.length > 0 ? "moved it to generation failed (Retry is open)" : null;
}

async function settleSend(db: Db, p: StuckRow, cutoff: string, now: Date): Promise<string | null> {
  const { data: deliveries, error } = await db
    .from("deliveries")
    .select("id, status, approved_fingerprint")
    .eq("proposal_id", p.id)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  const latest = (deliveries ?? [])[0] as { id: string; status: string; approved_fingerprint: string } | undefined;

  // The email went and was recorded; only the final status write was lost.
  if (latest?.status === "sent" && latest.approved_fingerprint === p.approved_fingerprint) {
    const expires = new Date(now.getTime() + LINK_LIFETIME_DAYS * 24 * 60 * 60 * 1000);
    const { data, error: sentError } = await db
      .from("proposals")
      .update({ status: "sent", sent_at: now.toISOString(), expires_at: expires.toISOString(), last_error: null })
      .eq("id", p.id)
      .eq("status", "sending")
      .lt("status_changed_at", cutoff)
      .select("id");
    if (sentError) throw new Error(sentError.message);
    return data && data.length > 0 ? "found the email was sent, so marked it sent" : null;
  }

  // Unknown whether the email went: the delivery becomes "uncertain" FIRST, so Retry asks for the
  // Sent-folder check before anything else can happen.
  if (latest?.status === "sending") {
    const { error: deliveryError } = await db.from("deliveries").update({ status: "uncertain", error_code: "stuck_timeout" }).eq("id", latest.id).eq("status", "sending");
    if (deliveryError) throw new Error(deliveryError.message);
  }
  const { data, error: failError } = await db
    .from("proposals")
    .update({ status: "send_failed", last_error: TIMED_OUT_SEND })
    .eq("id", p.id)
    .eq("status", "sending")
    .lt("status_changed_at", cutoff)
    .select("id");
  if (failError) throw new Error(failError.message);
  return data && data.length > 0 ? "moved it to send failed (check the Sent folder before Retry)" : null;
}

/** For the daily job and "Run check now": runs the check and records a heartbeat row, ok or not. */
export async function runWatchdogWithHeartbeat(db: Db, source: "cron" | "manual"): Promise<WatchdogReport & { heartbeat: boolean }> {
  const started = Date.now();
  let report: WatchdogReport;
  try {
    report = await recoverStuck(db, { source });
  } catch (err) {
    report = { found: 0, fixed: 0, errors: [err instanceof Error ? err.message : String(err)] };
  }
  const { error } = await db.from("watchdog_heartbeats").insert({
    source,
    stuck_found: report.found,
    stuck_fixed: report.fixed,
    ok: report.errors.length === 0,
    error: report.errors.length ? report.errors.join(" | ").slice(0, 1000) : null,
    duration_ms: Date.now() - started,
  });
  if (error) console.error(`[watchdog] heartbeat could not be written: ${error.message}`);
  return { ...report, heartbeat: !error };
}

/** For page loads: never throws, never slows the page with an error. */
export async function recoverStuckQuietly(makeDb: () => Db, opts: { source: "page" | "dashboard"; proposalId?: string }): Promise<number> {
  try {
    const r = await recoverStuck(makeDb(), opts);
    if (r.errors.length) console.error(`[watchdog] ${opts.source}: ${r.errors.join(" | ")}`);
    return r.fixed;
  } catch (err) {
    console.error(`[watchdog] ${opts.source}: ${err instanceof Error ? err.message : String(err)}`);
    return 0;
  }
}
