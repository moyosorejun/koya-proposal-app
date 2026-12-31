// The Health page's checks (A15, E13, E35, source matrix rows 12 and 14). One function per source.
// Each runs on its own with a 5-second limit and never throws, so one dead source can never break the
// page or hide the others. Nothing here prints a secret: configuration is reported by NAME only.
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import nodemailer from "nodemailer";
import { DEFAULT_MODEL } from "@/lib/ai/pricing";
import { aiEnv, checkAllEnv, cronEnv, mailEnv } from "@/lib/env";
import { supabasePublicEnv } from "@/lib/env.public";
import { STUCK_AFTER_MS } from "@/lib/proposal/watchdog";
import type { Db } from "@/lib/proposal/service";

export type CheckState = "ok" | "warn" | "down";
export type Check = { state: CheckState; summary: string; detail?: string; ms?: number };

export const CHECK_TIMEOUT_MS = 5000;
/** The daily job runs once a day; a heartbeat older than this means it did not run (row 14). */
export const HEARTBEAT_STALE_MS = 26 * 60 * 60 * 1000;

class TimedOut extends Error {}

/** Runs one check with the time limit; a throw or a timeout becomes a "down" result with the reason. */
export async function timed(run: () => Promise<Check>, limitMs = CHECK_TIMEOUT_MS): Promise<Check> {
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      run(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new TimedOut()), limitMs);
      }),
    ]);
    return { ...result, ms: result.ms ?? Date.now() - started };
  } catch (err) {
    return {
      state: "down",
      summary: err instanceof TimedOut ? `No answer within ${limitMs / 1000} seconds.` : "The check failed.",
      detail: err instanceof TimedOut ? undefined : err instanceof Error ? err.message.slice(0, 300) : String(err).slice(0, 300),
      ms: Date.now() - started,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Database: one tiny read, plus whether the fifth database update has been run. */
export function checkDatabase(db: Db): Promise<Check> {
  return timed(async () => {
    const { error } = await db.from("profiles").select("id").limit(1);
    if (error) return { state: "down", summary: "The database did not answer the test read.", detail: error.message };
    const { error: columnError } = await db.from("proposals").select("last_logging_error").limit(1);
    if (columnError) return { state: "warn", summary: "Reachable, but the fifth database update (Phase 4a) has not been run.", detail: columnError.message };
    return { state: "ok", summary: "Reachable. All database updates are in." };
  });
}

/** Auth: Supabase's own health endpoint (the service that signs people in). */
export function checkAuth(): Promise<Check> {
  return timed(async () => {
    const env = supabasePublicEnv();
    const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/health`, {
      headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
      cache: "no-store",
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    return res.ok ? { state: "ok", summary: "The sign-in service is answering." } : { state: "down", summary: `The sign-in service answered ${res.status}.` };
  });
}

/** Claude: is the key set? (No call: that happens only on "Check Claude now", see checkClaudeLive.) */
export function checkClaudeConfig(): Check {
  try {
    const env = aiEnv();
    return { state: "ok", summary: `Key is set. Model: ${env.ANTHROPIC_MODEL || DEFAULT_MODEL}.` };
  } catch {
    return { state: "down", summary: "ANTHROPIC_API_KEY is not set: Generate, Revise and Fill will refuse with \"AI service not configured\"." };
  }
}

/** Claude, live: looks the model up. This uses no tokens and costs nothing. */
export function checkClaudeLive(): Promise<Check> {
  return timed(async () => {
    const env = aiEnv();
    const model = env.ANTHROPIC_MODEL || DEFAULT_MODEL;
    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 0, timeout: CHECK_TIMEOUT_MS });
    try {
      await client.models.retrieve(model);
      return { state: "ok", summary: `Claude answered and knows ${model}. No tokens used.` };
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 401) return { state: "down", summary: "Claude refused the key (401). Check ANTHROPIC_API_KEY in Vercel." };
      if (status === 404) return { state: "down", summary: `Claude does not know the model "${model}". Check ANTHROPIC_MODEL.` };
      if (status === 429) return { state: "warn", summary: "Claude is rate limiting this key (429). Generation will retry, then ask to try later." };
      return { state: "down", summary: status ? `Claude answered ${status}.` : "Claude could not be reached.", detail: err instanceof Error ? err.message.slice(0, 300) : undefined };
    }
  });
}

/** Email: signs in to Gmail SMTP and signs out again. No email is sent. */
export function checkSmtp(): Promise<Check> {
  return timed(async () => {
    let env: ReturnType<typeof mailEnv>;
    try {
      env = mailEnv();
    } catch {
      return { state: "down", summary: "GMAIL_USER or GMAIL_APP_PASSWORD is not set: Send will refuse before doing anything." };
    }
    const transport = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD },
      connectionTimeout: CHECK_TIMEOUT_MS,
      greetingTimeout: CHECK_TIMEOUT_MS,
      socketTimeout: CHECK_TIMEOUT_MS,
    });
    try {
      await transport.verify();
      return { state: "ok", summary: "Gmail accepted the sign-in. No email was sent." };
    } catch (err) {
      const code = (err as { code?: string; responseCode?: number }).responseCode ?? (err as { code?: string }).code;
      return { state: "down", summary: `Gmail did not accept the sign-in${code ? ` (${code})` : ""}.`, detail: err instanceof Error ? err.message.slice(0, 300) : undefined };
    } finally {
      transport.close();
    }
  });
}

/** Configuration: names of missing or invalid settings, never values. */
export function checkConfig(): Check & { missing: string[]; invalid: string[]; testInbox: string | null } {
  const { missing, invalid } = checkAllEnv();
  let cronSet = false;
  try {
    cronSet = Boolean(cronEnv().CRON_SECRET);
  } catch {
    cronSet = false;
  }
  let testInbox: string | null = null;
  try {
    testInbox = mailEnv().CLIENT_EMAIL_OVERRIDE ?? null;
  } catch {
    testInbox = null;
  }
  const allMissing = [...missing, ...(cronSet || missing.includes("CRON_SECRET") ? [] : ["CRON_SECRET"])];
  if (allMissing.length || invalid.length) {
    return {
      state: "down",
      summary: `${allMissing.length + invalid.length} ${allMissing.length + invalid.length === 1 ? "setting needs" : "settings need"} attention in Vercel.`,
      missing: allMissing,
      invalid,
      testInbox,
    };
  }
  return { state: "ok", summary: "Every setting is present.", missing: [], invalid: [], testInbox };
}

export type Heartbeat = { ran_at: string; source: string; stuck_found: number; stuck_fixed: number; ok: boolean; error: string | null; duration_ms: number };

/** The daily check: when it last ran, and whether it worked. Red if it has not run in 26 hours. */
export function checkHeartbeat(db: Db, now = new Date()): Promise<Check & { last?: Heartbeat; lastCron?: Heartbeat }> {
  return timed(async () => {
    const [{ data, error }, { data: cron }] = await Promise.all([
      db.from("watchdog_heartbeats").select("ran_at, source, stuck_found, stuck_fixed, ok, error, duration_ms").order("ran_at", { ascending: false }).limit(1),
      db.from("watchdog_heartbeats").select("ran_at, source, stuck_found, stuck_fixed, ok, error, duration_ms").eq("source", "cron").order("ran_at", { ascending: false }).limit(1),
    ]);
    if (error) return { state: "down", summary: "The check history could not be read.", detail: error.message };
    const last = (data ?? [])[0] as Heartbeat | undefined;
    const lastCron = (cron ?? [])[0] as Heartbeat | undefined;
    if (!last) return { state: "down", summary: "The stuck check has never run. Click Run check now." };
    if (!last.ok) return { state: "down", summary: "The last stuck check failed.", detail: last.error ?? undefined, last, lastCron };
    const cronAge = lastCron ? now.getTime() - Date.parse(lastCron.ran_at) : Infinity;
    if (cronAge > HEARTBEAT_STALE_MS) {
      return { state: "warn", summary: lastCron ? "The daily job has not run in over 26 hours." : "The daily job has not run yet (it runs once a day after deploy).", last, lastCron };
    }
    return { state: "ok", summary: "The daily job ran in the last 26 hours.", last, lastCron };
  });
}

/** Proposals stuck right now (older than 10 minutes in generating or sending). Page loads repair them. */
export function checkStuck(db: Db, now = new Date()): Promise<Check & { count?: number }> {
  return timed(async () => {
    const cutoff = new Date(now.getTime() - STUCK_AFTER_MS).toISOString();
    const { count, error } = await db.from("proposals").select("id", { count: "exact", head: true }).in("status", ["generating", "sending"]).lt("status_changed_at", cutoff);
    if (error) return { state: "down", summary: "Could not count stuck proposals.", detail: error.message };
    const n = count ?? 0;
    return n ? { state: "warn", summary: `${n} ${n === 1 ? "proposal is" : "proposals are"} stuck. Run check now to repair.`, count: n } : { state: "ok", summary: "Nothing is stuck.", count: 0 };
  });
}

/** A sign-in refused for a wrong email or password (not one refused because the service was down). */
export const isWrongPassword = (e: { type: string; detail?: { reason?: string } | null }) => e.type === "sign_in_failed" && e.detail?.reason === "invalid_credentials";

/** Sign-ins refused for a wrong email or password in the last 24 hours. A sudden jump can mean someone guessing. */
export async function wrongPasswordCount(db: Db, now = new Date()): Promise<number | null> {
  let n: number | null = null;
  const check = await timed(async () => {
    const { count, error } = await db
      .from("proposal_events")
      .select("id", { count: "exact", head: true })
      .eq("type", "sign_in_failed")
      .eq("detail->>reason", "invalid_credentials")
      .gte("created_at", new Date(now.getTime() - 24 * 3600_000).toISOString());
    if (error) return { state: "down", summary: error.message };
    n = count ?? 0;
    return { state: "ok", summary: "" };
  });
  return check.state === "ok" ? n : null;
}

export type LoggingFailure = { id: string; company_name: string; last_logging_error: string; updated_at: string };

/**
 * Proposals whose Activity log could not be written (D56, side-panel finding 8). Those failures can
 * never appear in "Last 10 errors", because writing the error row is the very thing that failed;
 * the reason is kept on the proposal instead, and listed here.
 */
export async function loggingFailures(db: Db): Promise<{ ok: true; rows: LoggingFailure[] } | { ok: false }> {
  let rows: LoggingFailure[] = [];
  const check = await timed(async () => {
    const { data, error } = await db
      .from("proposals")
      .select("id, company_name, last_logging_error, updated_at")
      .not("last_logging_error", "is", null)
      .order("updated_at", { ascending: false })
      .limit(5);
    if (error) return { state: "down", summary: error.message };
    rows = (data ?? []) as LoggingFailure[];
    return { state: "ok", summary: "" };
  });
  return check.state === "ok" ? { ok: true, rows } : { ok: false };
}

export type ErrorEvent = { id: string; type: string; message: string; created_at: string; proposal_id: string | null };

/**
 * The last 10 system errors, newest first. A mistyped password is a person's slip, not a fault, so
 * those sign-ins are counted separately (`wrongPasswordCount`) instead of pushing real failures off
 * this list (side-panel finding 7). A sign-in that failed because the service was down still shows.
 */
export async function recentErrors(db: Db): Promise<{ ok: true; rows: ErrorEvent[] } | { ok: false }> {
  let rows: ErrorEvent[] = [];
  const check = await timed(async () => {
    const { data, error } = await db
      .from("proposal_events")
      .select("id, type, message, created_at, proposal_id, detail")
      .eq("status", "error")
      .order("created_at", { ascending: false })
      .limit(60);
    if (error) return { state: "down", summary: error.message };
    rows = ((data ?? []) as (ErrorEvent & { detail?: { reason?: string } | null })[])
      .filter((e) => !isWrongPassword(e))
      .slice(0, 10)
      .map(({ id, type, message, created_at, proposal_id }) => ({ id, type, message, created_at, proposal_id }));
    return { state: "ok", summary: "" };
  });
  return check.state === "ok" ? { ok: true, rows } : { ok: false };
}
