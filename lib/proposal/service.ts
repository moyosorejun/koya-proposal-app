// Every proposal step (Phase 2). Each function:
//  1. gets the already-checked signed-in user (CLAUDE.md rule 3; the server action checks first),
//  2. re-checks the role and status rules from rules.ts (never trusts the button),
//  3. claims the work with a conditional update (UPDATE ... WHERE <expected state> RETURNING,
//     rule 5), so a double click or a second tab does nothing,
//  4. writes an event for success, refusal and failure (rule 6).
// Writes use the secret-key client (D17); signed-in users can only read.
import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CurrentUser } from "@/lib/auth";
import { logEvent, type EventInput } from "@/lib/events";
import { withRetry } from "@/lib/retry";
import { takeFlag, TestModeFailure } from "@/lib/test-mode";
import { generateProposal, type CallRecord, type MessagesClient } from "@/lib/ai/generate";
import { readGeneration, type GenerationOutput } from "@/lib/ai/schema";
import { REVISE_MAX_INSTRUCTION } from "@/lib/ai/prompt";
import { reviseSection } from "@/lib/ai/revise";
import { cleanFill, FILL_FIELDS, fillFromDocument, type FillField } from "@/lib/ai/fill";
import { FIELD_LABELS, LIMITS, type Intake } from "@/lib/intake";
import { isProposalStatus, type ProposalStatus } from "@/lib/status";
import { clientEmailHtml, clientEmailSubject, clientEmailText } from "@/lib/email/client-email";
import { mailSettings, sendMail, type MailResult } from "@/lib/email/send";
import { pdfFilename, renderProposalPdf } from "@/lib/pdf/proposal-pdf";
import { contentFingerprint } from "./fingerprint";
import { fillPlaceholders, formatCallDate, type NameFacts } from "./placeholders";
import { commentHasSubstance } from "./comment-reasons";
import { canApprove, canDismissFlag, canManageLink, canRegenerate, changesUnanswered, canEdit, canGenerate, canRequestChanges, canSend, canSubmit, type Actor, type ProposalFacts } from "./rules";
import { checkText, keyOf, newFactKeys } from "./fact-check";
import { countFlags, flagsFor, loadFactContext, type SectionFlags } from "./fact-context";
import { answerMarker, findNeedsInput, isSectionKey, SECTION_KEYS, sectionPosition, type SectionKey } from "./sections";

export type Db = SupabaseClient;
export type Result<T = undefined> =
  | { ok: true; message: string; data?: T; loggingFailed?: boolean }
  | { ok: false; message: string; code?: string; loggingFailed?: boolean };

export const LINK_LIFETIME_DAYS = 30; // A25: client links expire 30 days after sending
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_LINK_DAYS = 365;

/** Extend adds LINK_LIFETIME_DAYS to the current expiry (or to now, if it has passed). Null when that
 *  would leave the link open for more than a year, so a client link never stays open indefinitely. */
export function extendedExpiry(current: string | null, now: Date): Date | null {
  const from = Math.max(now.getTime(), current ? Date.parse(current) || 0 : 0);
  const next = from + LINK_LIFETIME_DAYS * DAY_MS;
  return next - now.getTime() > MAX_LINK_DAYS * DAY_MS ? null : new Date(next);
}
export const MAX_SECTION_CHARS = 20_000;
export const MAX_COMMENT_CHARS = 2000;

export type ProposalRow = {
  id: string;
  created_by: string;
  client_name: string;
  client_email: string;
  company_name: string;
  date_of_call: string;
  salesperson_name: string;
  intake: Intake;
  status: ProposalStatus;
  approved_by: string | null;
  approved_at: string | null;
  approved_fingerprint: string | null;
  share_token: string | null;
  share_revoked: boolean;
  sent_at: string | null;
  expires_at: string | null;
  last_error: string | null;
};

export type SectionRow = { id: string; key: SectionKey; position: number; content: string; current_version: number; updated_at: string; locked_at?: string | null };

const PROPOSAL_COLUMNS =
  "id, created_by, client_name, client_email, company_name, date_of_call, salesperson_name, intake, status, approved_by, approved_at, approved_fingerprint, share_token, share_revoked, sent_at, expires_at, last_error";

class DbError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "DbError";
  }
}

/** Retries a database write that failed on the network or a 5xx (A19). */
async function write<T>(fn: () => PromiseLike<{ data: T; error: { message: string } | null; status: number }>): Promise<T> {
  const { value } = await withRetry(async () => {
    const { data, error, status } = await fn();
    if (error) throw new DbError(error.message, status);
    return data;
  });
  return value;
}

/** The message for a database that could not be reached, used by every claim (Phase 4a, row 3). */
export const DB_UNREACHABLE = "The database could not be reached. Nothing changed. Try again in a minute.";

export type Claim<T> = { kind: "claimed"; rows: T[] } | { kind: "none" } | { kind: "db_error"; error: unknown };

/**
 * A conditional update ("claim", rule 5) with retries. It tells apart the two ways it can come back
 * empty: someone else got there first ("none"), or the database could not be reached ("db_error").
 * Before Phase 4a both looked the same, so a database outage was shown as "already being sent".
 */
async function claim<T = { id: string }>(fn: () => PromiseLike<{ data: T[] | null; error: { message: string } | null; status: number }>): Promise<Claim<T>> {
  try {
    const rows = await write(fn);
    return rows && rows.length > 0 ? { kind: "claimed", rows } : { kind: "none" };
  } catch (error) {
    return { kind: "db_error", error };
  }
}

/** A status write that must not be lost (fail paths, final status). Retried; if it still fails it is
 *  reported on the server console and the stuck check repairs the proposal later (A20). */
async function mustWrite(label: string, fn: () => PromiseLike<{ data: unknown; error: { message: string } | null; status: number }>): Promise<boolean> {
  try {
    await write(fn);
    return true;
  } catch (err) {
    console.error(`[service] ${label} could not be saved: ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

const actorOf = (u: CurrentUser): Actor => ({ id: u.id, role: u.role });
const factsOf = (p: ProposalRow): ProposalFacts => ({ status: p.status, createdBy: p.created_by });
const namesOf = (p: ProposalRow): NameFacts => ({
  client_name: p.client_name,
  company_name: p.company_name,
  salesperson_name: p.salesperson_name,
  date_of_call: p.date_of_call,
});

/** Logs and remembers whether logging worked, so the action can say "logging failed" (E34). */
class Log {
  failed = false;
  private checked = false;
  /** When the action started: every event records how far in it was written, so a slow step can be found in the log. */
  private readonly started = Date.now();
  constructor(private readonly proposalId: string | null, private readonly actorId: string, private readonly db?: Db) {}
  async event(e: Omit<EventInput, "proposalId" | "actorId">) {
    // TEST MODE "logging": the first event of one action fails to write (checked once per action).
    let forceFailure: string | undefined;
    if (!this.checked && this.db) {
      this.checked = true;
      if (await takeFlag(this.db, "logging", { proposalId: this.proposalId, actorId: this.actorId })) forceFailure = "TEST MODE: the activity log could not be written.";
    }
    const r = await logEvent({ ...e, detail: { ...(e.detail ?? {}), elapsed_ms: Date.now() - this.started }, proposalId: this.proposalId, actorId: this.actorId }, { forceFailure });
    if (!r.logged) this.failed = true;
  }
  result<T>(r: Result<T>): Result<T> {
    if (!this.failed) return r;
    return { ...r, loggingFailed: true, message: `${r.message} (Note: logging failed; the step itself ${r.ok ? "worked" : "did not run"}.)` };
  }
}

export async function loadProposal(db: Db, id: string): Promise<ProposalRow | null> {
  const { data, error } = await db.from("proposals").select(PROPOSAL_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new DbError(error.message, 500);
  if (!data || !isProposalStatus(data.status)) return null;
  return data as ProposalRow;
}

export async function loadSections(db: Db, proposalId: string): Promise<SectionRow[]> {
  const { data, error } = await db
    .from("proposal_sections")
    .select("id, key, position, content, current_version, updated_at, locked_at")
    .eq("proposal_id", proposalId)
    .order("position");
  if (error) throw new DbError(error.message, 500);
  return (data ?? []).filter((s) => isSectionKey(s.key)) as SectionRow[];
}

// ---------------------------------------------------------------- fact check (A6, D55)

type FlagsNow = { ok: true; list: SectionFlags[]; count: number } | { ok: false };

/** The open flags right now, worked out from the current text. ok: false means "could not check": fail closed. */
async function factFlagsNow(db: Db, p: ProposalRow, sections: SectionRow[]): Promise<FlagsNow> {
  try {
    const ctx = await loadFactContext(db, p.id, p.intake);
    const list = flagsFor(sections, ctx.allowed);
    return { ok: true, list, count: countFlags(list) };
  } catch {
    return { ok: false };
  }
}

const describeFlags = (list: SectionFlags[]) =>
  list.map((s) => `${s.key.replace(/_/g, " ")}: ${s.flags.map((f) => f.value).join(", ")}`).join("; ");

/** After a draft or a revision by Claude: log what the fact check found, so it is in the history. */
async function logFactCheck(db: Db, p: ProposalRow, sections: SectionRow[], log: Log, scope: string) {
  const now = await factFlagsNow(db, p, sections);
  if (!now.ok) {
    await log.event({ type: "fact_check_failed", status: "error", message: `The fact check could not run after ${scope}. Submit and approval stay blocked until it can.` });
    return;
  }
  if (now.count === 0) {
    await log.event({ type: "fact_check_clean", status: "success", message: `Fact check after ${scope}: every price, date and number matches the inputs.` });
    return;
  }
  await log.event({
    type: "fact_check_flagged",
    status: "info",
    message: `Fact check after ${scope}: ${now.count} ${now.count === 1 ? "value is" : "values are"} not in the inputs (${describeFlags(now.list)}).`.slice(0, 1900),
    detail: { flags: now.list },
  });
}

/**
 * A value a person typed by hand is their own input, not something Claude made up. It is stored
 * as "checked by a person", with their name, so the approver can still see it (D55).
 */
async function confirmTypedFacts(db: Db, p: ProposalRow, user: CurrentUser, section: { id: string; key: string }, previous: string, next: string, log: Log) {
  const typed = newFactKeys(previous, next);
  if (typed.size === 0) return;
  let flags;
  try {
    const ctx = await loadFactContext(db, p.id, p.intake);
    flags = checkText(next, ctx.allowed).filter((f) => typed.has(f.key));
  } catch {
    await log.event({ type: "fact_check_failed", status: "error", message: `The fact check could not run after ${user.fullName} edited ${section.key.replace(/_/g, " ")}.` });
    return;
  }
  if (flags.length === 0) return;
  const now = new Date().toISOString();
  const { error } = await db.from("fact_check_flags").insert(
    flags.map((f) => ({
      proposal_id: p.id,
      section_id: section.id,
      flagged_value: f.value,
      reason: f.reason,
      status: "dismissed",
      dismissed_by: user.id,
      dismiss_reason: `Typed by hand by ${user.fullName}.`,
      dismissed_at: now,
    })),
  );
  if (error) {
    await log.event({ type: "fact_check_failed", status: "error", message: "Values typed by hand could not be recorded; they will show as flags.", detail: { error: error.message } });
    return;
  }
  await log.event({
    type: "fact_typed_by_hand",
    status: "info",
    message: `${user.fullName} typed ${flags.map((f) => f.value).join(", ")} in ${section.key.replace(/_/g, " ")} by hand. Shown to the approver as checked by a person.`,
    detail: { values: flags.map((f) => f.value) },
  });
}

export async function dismissFactFlag(
  db: Db,
  user: CurrentUser,
  proposalId: string,
  sectionId: string,
  value: string,
  rawReason: string,
): Promise<Result> {
  const log = new Log(proposalId, user.id, db);
  const reason = rawReason.trim();
  if (reason.length < 5) return { ok: false, message: "Write why this value is right (at least a few words), so the approver can see it." };
  if (reason.length > 500) return { ok: false, message: "Keep the reason under 500 characters." };
  // Proposal and sections in one round trip (speed pass after the side-panel test).
  const [p, sections] = await Promise.all([loadProposal(db, proposalId), loadSections(db, proposalId)]);
  if (!p) return { ok: false, message: "This proposal does not exist." };
  const refusal = canDismissFlag(actorOf(user), factsOf(p));
  if (refusal) {
    await log.event({ type: "fact_dismiss_refused", status: "info", message: refusal });
    return log.result({ ok: false, message: refusal });
  }
  const now = await factFlagsNow(db, p, sections);
  if (!now.ok) return { ok: false, message: "The fact check could not load. Try again in a minute." };
  const key = keyOf(value);
  const flag = now.list.find((s) => s.sectionId === sectionId)?.flags.find((f) => f.key === key);
  if (!flag) return { ok: true, message: "This value is no longer flagged." };

  const { error } = await db.from("fact_check_flags").insert({
    proposal_id: proposalId,
    section_id: sectionId,
    flagged_value: flag.value,
    reason: flag.reason,
    status: "dismissed",
    dismissed_by: user.id,
    dismiss_reason: reason,
    dismissed_at: new Date().toISOString(),
  });
  if (error) {
    await log.event({ type: "fact_dismiss_failed", status: "error", message: `Could not dismiss the flag on ${flag.value}.`, detail: { error: error.message } });
    return log.result({ ok: false, message: "The flag could not be dismissed (database error). Try again." });
  }
  const section = sections.find((s) => s.id === sectionId);
  await log.event({
    type: "fact_flag_dismissed",
    status: "success",
    message: `${user.fullName} dismissed the fact-check flag on ${flag.value} in ${section?.key.replace(/_/g, " ") ?? "a section"}: "${reason.slice(0, 300)}"`,
    detail: { value: flag.value, reason },
  });
  return log.result({ ok: true, message: "Flag dismissed" });
}

// ---------------------------------------------------------------- create

export type UploadedDocument = { filename: string; text: string };

export async function createProposal(
  db: Db,
  user: CurrentUser,
  intake: Intake,
  supportingText: string,
  document: UploadedDocument | null = null,
): Promise<Result<{ id: string }>> {
  const log = new Log(null, user.id, db);
  let id: string;
  try {
    const row = await write(() =>
      db
        .from("proposals")
        .insert({
          created_by: user.id,
          client_name: intake.client_name,
          client_email: intake.client_email,
          company_name: intake.company_name,
          date_of_call: intake.date_of_call,
          salesperson_name: intake.salesperson_name,
          intake,
          status: "draft",
        })
        .select("id")
        .single(),
    );
    id = (row as { id: string }).id;
  } catch (err) {
    await log.event({ type: "create_failed", status: "error", message: "Could not save a new proposal.", detail: { error: err } });
    return log.result({ ok: false, message: "The proposal could not be saved. Nothing was generated. Try again in a minute." });
  }

  const plog = new Log(id, user.id, db);
  await plog.event({
    type: "created",
    status: "success",
    message: `Proposal created for ${intake.company_name} by ${user.fullName}.`,
    detail: { company: intake.company_name, client_email: intake.client_email },
  });

  if (supportingText) {
    try {
      await write(() =>
        db.from("supporting_materials").insert({ proposal_id: id, kind: "text", extracted_text: supportingText, created_by: user.id }).select("id").single(),
      );
      await plog.event({ type: "supporting_material_added", status: "success", message: `Supporting notes added (${supportingText.length} characters).` });
    } catch (err) {
      await plog.event({ type: "supporting_material_failed", status: "error", message: "The supporting notes could not be saved.", detail: { error: err } });
      return plog.result({ ok: true, message: "Proposal saved, but the supporting notes could not be saved. Add them again before generating.", data: { id } });
    }
  }
  // D46: an uploaded document keeps only its text and name. It is supporting material like the notes.
  if (document) {
    try {
      await write(() =>
        db
          .from("supporting_materials")
          .insert({ proposal_id: id, kind: "file", filename: document.filename, extracted_text: document.text, created_by: user.id })
          .select("id")
          .single(),
      );
      await plog.event({ type: "supporting_material_added", status: "success", message: `Uploaded document ${document.filename} added (${document.text.length} characters).`, detail: { filename: document.filename } });
    } catch (err) {
      await plog.event({ type: "supporting_material_failed", status: "error", message: `The uploaded document ${document.filename} could not be saved.`, detail: { error: err } });
      return plog.result({ ok: true, message: "Proposal saved, but the uploaded document could not be saved. Its facts are only in the fields you filled.", data: { id } });
    }
  }
  return plog.result({ ok: true, message: "Proposal saved.", data: { id } });
}

// ---------------------------------------------------------------- fill from document (D46)

/** A person can fill from the same document once, and from at most this many documents a day (cost control, rule 9). */
export const MAX_FILLS_PER_DAY = 20;

export async function fillIntakeFromDocument(
  db: Db,
  user: CurrentUser,
  rawText: string,
  filename: string,
  makeAi: AiFactory,
): Promise<Result<{ fields: Partial<Record<FillField, string>> }>> {
  const log = new Log(null, user.id, db);
  const text = rawText.trim();
  if (!text) return { ok: false, message: "Upload a document first." };
  if (text.length > LIMITS.supporting_text) return { ok: false, message: "This document is too long to fill from. Upload a shorter one." };
  const hash = createHash("sha256").update(text).digest("hex");

  // One fill per document (D46): the same text cannot be sent to Claude twice by this person.
  const [{ data: earlier, error: earlierError }, { count, error: countError }] = await Promise.all([
    db.from("proposal_events").select("id").eq("type", "document_filled").eq("actor_id", user.id).contains("detail", { sha256: hash }).limit(1),
    db
      .from("ai_calls")
      .select("id", { count: "exact", head: true })
      .eq("purpose", "fill")
      .eq("created_by", user.id)
      .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()),
  ]);
  if (earlierError || countError) return { ok: false, message: "Could not check earlier fills. Try again in a minute, or type the fields by hand." };
  if (earlier && earlier.length > 0) return { ok: false, message: "This document was already used to fill a form. Edit the fields by hand, or upload a different document." };
  if ((count ?? 0) >= MAX_FILLS_PER_DAY) {
    await log.event({ type: "fill_refused", status: "info", message: `${user.fullName} reached the daily limit of ${MAX_FILLS_PER_DAY} document fills.` });
    return log.result({ ok: false, message: `You have filled from ${MAX_FILLS_PER_DAY} documents today, the daily limit. Type the fields by hand.` });
  }

  let ai: ReturnType<AiFactory>;
  try {
    // TEST MODE "ai_fill": Claude fails on every try; the form keeps what was typed.
    ai = (await takeFlag(db, "ai_fill", { proposalId: null, actorId: user.id })) ? testModeAi(makeAi) : makeAi();
  } catch {
    await log.event({ type: "fill_failed", status: "error", message: "Fill from document: the AI service is not configured." });
    return log.result({ ok: false, message: "AI service not configured, contact an admin. Type the fields by hand. Nothing was charged." });
  }
  let result: Awaited<ReturnType<typeof fillFromDocument>>;
  try {
    result = await fillFromDocument({ client: ai.client, model: ai.model, documentText: text });
  } catch (err) {
    await log.event({ type: "fill_failed", status: "error", message: "Fill from document stopped on an unexpected error.", detail: { error: err } });
    return log.result({ ok: false, message: "The document could not be read by the AI. Type the fields by hand, or try again." });
  }
  await writeAiCalls(db, null, user.id, result.calls, log);
  const spend = result.calls.reduce((sum, c) => sum + c.cost_usd, 0);
  if (!result.ok) {
    await log.event({ type: "fill_failed", status: "error", message: `Fill from ${filename} failed: ${result.message}`, detail: { code: result.errorCode, cost_usd: spend, sha256: hash } });
    return log.result({ ok: false, message: `${result.message}` });
  }
  const { fields, dropped } = cleanFill(result.output.fields, text, new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" }));
  const names = Object.keys(fields);
  const droppedNote = dropped.length ? ` Not filled, because the document does not state them exactly: ${dropped.map((f) => FIELD_LABELS[f].toLowerCase()).join(", ")}. Type those by hand.` : "";
  await log.event({
    type: "document_filled",
    status: "success",
    message: `${user.fullName} filled ${names.length} of ${FILL_FIELDS.length} fields from ${filename}${dropped.length ? ` (${dropped.length} dropped: not in the document)` : ""}. Estimated cost $${spend.toFixed(4)}.`,
    detail: { sha256: hash, filename, fields: names, dropped, cost_usd: spend, model: ai.model },
  });
  return log.result({
    ok: true,
    message: names.length ? `Filled ${names.length} of ${FILL_FIELDS.length} fields from ${filename}. Check each one before you generate.${droppedNote}` : `${filename} did not contain the proposal details. Type them by hand.`,
    data: { fields },
  });
}

// ---------------------------------------------------------------- generate

async function writeAiCalls(
  db: Db,
  proposalId: string | null,
  userId: string,
  calls: CallRecord[],
  log: Log,
  sectionKey: SectionKey | null = null,
) {
  for (const c of calls) {
    try {
      await write(() =>
        db
          .from("ai_calls")
          .insert({
            proposal_id: proposalId,
            section_key: sectionKey,
            purpose: c.purpose,
            model: c.model,
            input_tokens: c.input_tokens,
            output_tokens: c.output_tokens,
            cost_usd: c.cost_usd,
            duration_ms: c.duration_ms,
            attempts: Math.min(10, c.attempts),
            status: c.status,
            error_code: c.error_code,
            output: c.output,
            created_by: userId,
          })
          .select("id")
          .single(),
      );
    } catch (err) {
      await log.event({ type: "ai_call_log_failed", status: "error", message: "An AI call could not be recorded in ai_calls.", detail: { error: err, call: { ...c, output: undefined } } });
    }
  }
}

/** Email addresses compare without case or surrounding spaces. */
const sameAddress = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export type AiFactory = () => { client: MessagesClient; model: string };

/** TEST MODE stand-in for Claude: every try fails like a real outage (HTTP 503), so the real retry and
 *  failure path runs. It never contacts Claude, so forcing a failure costs nothing and needs no key. */
export function testModeAi(makeAi: AiFactory): ReturnType<AiFactory> {
  let model = "test-mode";
  try {
    model = makeAi().model;
  } catch {
    // No key configured: the forced failure still works.
  }
  const client = {
    messages: {
      create: async () => {
        throw Object.assign(new Error("TEST MODE: the AI service is unavailable (503)."), { status: 503, name: "APIError" });
      },
    },
  } as unknown as MessagesClient;
  return { client, model };
}

export async function generateDraft(db: Db, user: CurrentUser, proposalId: string, makeAi: AiFactory): Promise<Result> {
  const log = new Log(proposalId, user.id, db);
  const p = await loadProposal(db, proposalId);
  if (!p) return { ok: false, message: "This proposal does not exist." };

  const refusal = canGenerate(actorOf(user), factsOf(p));
  if (refusal) {
    await log.event({ type: "generate_refused", status: "info", message: refusal, detail: { status: p.status } });
    return log.result({ ok: false, message: refusal });
  }

  // The run lock (A9, E14): only one request can move the proposal into "generating".
  const claimed = await claim(() => db.from("proposals").update({ status: "generating", last_error: null }).eq("id", proposalId).in("status", ["draft", "generation_failed"]).select("id"));
  if (claimed.kind === "db_error") {
    await log.event({ type: "generate_failed_to_start", status: "error", message: DB_UNREACHABLE, detail: { code: "db_unreachable", error: claimed.error } });
    return log.result({ ok: false, message: DB_UNREACHABLE, code: "db_unreachable" });
  }
  if (claimed.kind === "none") {
    await log.event({ type: "generate_refused", status: "info", message: "Generate was clicked while a draft was already being generated." });
    return log.result({ ok: false, message: "A draft is already being generated for this proposal. Wait for it to finish." });
  }

  const fail = async (message: string, code: string, detail: Record<string, unknown>) => {
    // Retried: a failure that cannot be recorded would leave the proposal in "generating". If it still
    // cannot be saved, the stuck check moves it to generation_failed within 10 minutes (A20).
    await mustWrite("generation_failed status", () => db.from("proposals").update({ status: "generation_failed", last_error: message }).eq("id", proposalId).eq("status", "generating").select("id"));
    await log.event({ type: "generation_failed", status: "error", message, detail: { code, ...detail } });
    return log.result<undefined>({ ok: false, message, code });
  };

  // TEST MODE "stuck": stop here as if the server was killed mid-generation, with the clock moved back
  // past the 10-minute limit, so reloading the page shows the stuck check repairing it (E41).
  if (await takeFlag(db, "stuck", { proposalId, actorId: user.id })) {
    await mustWrite("TEST MODE stuck back-date", () =>
      db.from("proposals").update({ status_changed_at: new Date(Date.now() - 11 * 60 * 1000).toISOString() }).eq("id", proposalId).eq("status", "generating").select("id"),
    );
    return log.result({ ok: false, message: "TEST MODE: generation stopped as if the server crashed. The stuck check moves it to Generation failed the next time this page loads (it may have done so already).", code: "test_stuck" });
  }

  // The notes must load: a draft written without them would silently miss what the salesperson gave (row 1).
  const { data: materials, error: materialsError } = await db.from("supporting_materials").select("extracted_text").eq("proposal_id", proposalId).order("created_at");
  if (materialsError) return fail("Your supporting notes could not be loaded, so nothing was sent to Claude. Click Retry generation in a minute.", "materials_unreadable", { error: materialsError.message });
  const supportingText = (materials ?? []).map((m) => m.extracted_text as string).join("\n\n");

  let ai: ReturnType<AiFactory>;
  let forcedAi = false;
  try {
    forcedAi = await takeFlag(db, "ai_generate", { proposalId, actorId: user.id });
    ai = forcedAi ? testModeAi(makeAi) : makeAi();
  } catch {
    // E13: no key configured. Nothing was sent to Claude, nothing was charged.
    return fail("AI service not configured, contact an admin. Nothing was charged.", "not_configured", {});
  }
  await log.event({ type: "generation_started", status: "info", message: `Generating the draft with ${ai.model}.` });

  let result: Awaited<ReturnType<typeof generateProposal>>;
  try {
    result = await generateProposal({ client: ai.client, model: ai.model, intake: p.intake, supportingText });
  } catch (err) {
    return fail("The draft could not be generated because of an unexpected error. Click Retry generation.", "unexpected", { error: err });
  }
  await writeAiCalls(db, proposalId, user.id, result.calls, log);

  const spend = result.calls.reduce((sum, c) => sum + c.cost_usd, 0);
  if (!result.ok) {
    const message = forcedAi ? `${result.message} (TEST MODE: Claude was not contacted, so this cost $0.)` : result.message;
    return fail(message, result.errorCode, { calls: result.calls.length, cost_usd: spend });
  }

  try {
    // TEST MODE "db_save": the save fails after Claude has written (and been paid for) the draft (E40).
    if (await takeFlag(db, "db_save", { proposalId, actorId: user.id })) throw new TestModeFailure("db_save", "TEST MODE: the database refused the save.", { status: 503 });
    await saveDraftSections(db, p, user, result.output);
  } catch (err) {
    // A19: the raw model output is kept in ai_calls.output, so nothing is lost.
    return fail("The draft was written but could not be saved. Its text is kept: click Recover draft (no new Claude call, no cost).", "save_failed", { error: err });
  }

  const done = await claim(() => db.from("proposals").update({ status: "in_review", last_error: null }).eq("id", proposalId).eq("status", "generating").select("id"));
  if (done.kind !== "claimed") {
    return fail("The draft was saved but its status could not be updated. Click Recover draft (no new Claude call, no cost).", "status_update_failed", {});
  }

  // "Gaps" always means [Needs input] markers in the text, the same count that blocks submit (D35).
  // The model's own list is kept as notes for the salesperson: it can hold warnings with no marker.
  await logFactCheck(db, p, await loadSections(db, proposalId).catch(() => []), log, "the draft");

  const notes = result.output.gaps;
  const markers = SECTION_KEYS.reduce((n, key) => n + findNeedsInput(result.output.sections[key]).length, 0);
  await log.event({
    type: "generation_succeeded",
    status: "success",
    message: `Draft generated: 7 sections, ${markers} ${markers === 1 ? "gap" : "gaps"} to fill, ${notes.length} ${notes.length === 1 ? "note" : "notes"} from Claude. Estimated cost $${spend.toFixed(4)}.`,
    detail: { notes, used_supporting_material: result.output.used_supporting_material, repaired: result.repaired, cost_usd: spend, model: ai.model },
  });
  return log.result({ ok: true, message: markers ? `Draft generated. ${markers} ${markers === 1 ? "gap needs" : "gaps need"} your input.` : "Draft generated." });
}

/** Saves the 7 sections, names filled in by code (D36), each as version 1 (or the next version). Throws on a failed write. */
async function saveDraftSections(db: Db, p: ProposalRow, user: CurrentUser, output: GenerationOutput): Promise<void> {
  const names = namesOf(p);
  const existing = await loadSections(db, p.id);
  for (const key of SECTION_KEYS) {
    const content = fillPlaceholders(output.sections[key], names);
    const current = existing.find((s) => s.key === key);
    const version = (current?.current_version ?? 0) + 1;
    const section = current
      ? await write(() => db.from("proposal_sections").update({ content, current_version: version, locked_at: null }).eq("id", current.id).select("id").single())
      : await write(() => db.from("proposal_sections").insert({ proposal_id: p.id, key, position: sectionPosition(key), content, current_version: version }).select("id").single());
    await write(() =>
      db.from("section_versions").insert({ section_id: (section as { id: string }).id, version, content, source: "ai_generate", created_by: user.id }).select("id").single(),
    );
  }
}

/** Failure codes after which Claude's answer exists but never reached the sections (A19, E40). */
const RECOVERABLE_CODES = ["save_failed", "status_update_failed"];

/**
 * Recover draft (A19, E40): rebuilds the sections from Claude's answer kept in ai_calls.output.
 * No Claude call and no cost. Claimed like Generate, so it cannot run twice or alongside a Retry.
 */
export async function recoverDraft(db: Db, user: CurrentUser, proposalId: string): Promise<Result> {
  const log = new Log(proposalId, user.id, db);
  const p = await loadProposal(db, proposalId);
  if (!p) return { ok: false, message: "This proposal does not exist." };
  const refusal = p.status === "generation_failed" ? canGenerate(actorOf(user), factsOf(p)) : "There is no failed draft to recover on this proposal.";
  if (refusal) {
    await log.event({ type: "recover_refused", status: "info", message: refusal, detail: { status: p.status } });
    return log.result({ ok: false, message: refusal });
  }

  // Only after a save failure: other failures (Claude down, notes unreadable) have no answer to recover.
  const [{ data: lastFailure, error: failureError }, { data: lastCall, error: callError }] = await Promise.all([
    db.from("proposal_events").select("detail").eq("proposal_id", proposalId).eq("type", "generation_failed").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("ai_calls").select("status, output").eq("proposal_id", proposalId).is("section_key", null).in("purpose", ["generate", "repair"]).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (failureError || callError) {
    await log.event({ type: "recover_failed", status: "error", message: "Recover draft could not read the log.", detail: { code: "db_unreachable", error: (failureError ?? callError)?.message } });
    return log.result({ ok: false, message: DB_UNREACHABLE, code: "db_unreachable" });
  }
  const failureCode = (lastFailure?.detail as { code?: string } | null)?.code;
  const kept = lastCall?.status === "success" && typeof lastCall.output === "string" ? readGeneration(lastCall.output) : null;
  if (!failureCode || !RECOVERABLE_CODES.includes(failureCode) || !kept?.ok) {
    await log.event({ type: "recover_refused", status: "info", message: "Recover draft found no kept answer from the last attempt.", detail: { failure_code: failureCode ?? null } });
    return log.result({ ok: false, message: "There is no kept draft to recover: the last attempt failed before Claude finished. Click Retry generation instead." });
  }

  const claimed = await claim(() => db.from("proposals").update({ status: "generating", last_error: null }).eq("id", proposalId).eq("status", "generation_failed").select("id"));
  if (claimed.kind === "db_error") {
    await log.event({ type: "recover_failed", status: "error", message: DB_UNREACHABLE, detail: { code: "db_unreachable", error: claimed.error } });
    return log.result({ ok: false, message: DB_UNREACHABLE, code: "db_unreachable" });
  }
  if (claimed.kind === "none") return log.result({ ok: false, message: "This proposal changed meanwhile (a Retry may be running). The page now shows its latest state." });

  const fail = async (message: string, code: string, detail: Record<string, unknown> = {}) => {
    await mustWrite("generation_failed after recover", () => db.from("proposals").update({ status: "generation_failed", last_error: message }).eq("id", proposalId).eq("status", "generating").select("id"));
    await log.event({ type: "generation_failed", status: "error", message, detail: { code, recovering: true, ...detail } });
    return log.result<undefined>({ ok: false, message, code });
  };
  try {
    await saveDraftSections(db, p, user, kept.value);
  } catch (err) {
    return fail("The kept draft could not be saved either. Try Recover draft again in a minute.", "save_failed", { error: err });
  }
  const done = await claim(() => db.from("proposals").update({ status: "in_review", last_error: null }).eq("id", proposalId).eq("status", "generating").select("id"));
  if (done.kind !== "claimed") return fail("The draft was saved but its status could not be updated. Click Recover draft (no new Claude call, no cost).", "status_update_failed");

  await logFactCheck(db, p, await loadSections(db, proposalId).catch(() => []), log, "the recovered draft");
  const markers = SECTION_KEYS.reduce((n, key) => n + findNeedsInput(kept.value.sections[key]).length, 0);
  await log.event({ type: "draft_recovered", status: "success", message: `${user.fullName} recovered the draft from Claude's kept answer. No new Claude call, no cost.`, detail: { gaps: markers } });
  return log.result({ ok: true, message: markers ? `Draft recovered. ${markers} ${markers === 1 ? "gap needs" : "gaps need"} your input.` : "Draft recovered." });
}

// ---------------------------------------------------------------- shared by edit, revise, restore

/** A section lock older than this is left over from a crash or timeout and no longer counts (A20). */
export const LOCK_STALE_MS = 5 * 60 * 1000;
const lockCutoff = () => new Date(Date.now() - LOCK_STALE_MS).toISOString();
/** PostgREST filter: the section is not being revised by Claude right now. */
const notLocked = () => `locked_at.is.null,locked_at.lt.${lockCutoff()}`;

async function sectionLocked(db: Db, sectionId: string): Promise<boolean> {
  const { data } = await db.from("proposal_sections").select("locked_at").eq("id", sectionId).maybeSingle();
  const at = data?.locked_at ? Date.parse(String(data.locked_at)) : NaN;
  return !Number.isNaN(at) && at > Date.now() - LOCK_STALE_MS;
}

/**
 * D34 / A8: a change after submit or approval clears the approval and goes back to review. This
 * claim happens BEFORE any text is written, and only from the status we loaded. So if a Send
 * (approved -> sending) or an Approve (pending -> approved) lands first, the change is refused and
 * unapproved text never reaches a proposal that is being sent or was just approved (audit M1, L3).
 */
async function clearApprovalFirst(
  db: Db,
  p: ProposalRow,
  user: CurrentUser,
  sectionKey: string,
  verb: string,
  log: Log,
): Promise<{ ok: true; cleared: boolean } | { ok: false; reason: "db" | "changed" }> {
  if (p.status !== "pending_approval" && p.status !== "approved" && p.status !== "send_failed") return { ok: true, cleared: false };
  const cleared = await claim(() =>
    db.from("proposals").update({ status: "in_review", approved_by: null, approved_at: null, approved_fingerprint: null }).eq("id", p.id).eq("status", p.status).select("id"),
  );
  if (cleared.kind === "db_error") return { ok: false, reason: "db" };
  if (cleared.kind === "none") return { ok: false, reason: "changed" };
  await log.event({
    type: "approval_cleared",
    status: "info",
    message: `${user.fullName} ${verb} ${sectionKey.replace(/_/g, " ")} after it was ${p.status === "pending_approval" ? "submitted" : "approved"}, so it is back in review.`,
    detail: { previous_status: p.status },
  });
  return { ok: true, cleared: true };
}

// ---------------------------------------------------------------- edit

export async function editSection(
  db: Db,
  user: CurrentUser,
  proposalId: string,
  sectionId: string,
  rawContent: string,
  expectedVersion: number,
): Promise<Result<{ approvalCleared: boolean }>> {
  const log = new Log(proposalId, user.id, db);
  // Proposal and sections in one round trip (speed pass after the side-panel test).
  const [p, sections] = await Promise.all([loadProposal(db, proposalId), loadSections(db, proposalId)]);
  if (!p) return { ok: false, message: "This proposal does not exist." };
  const refusal = canEdit(actorOf(user), factsOf(p));
  if (refusal) {
    await log.event({ type: "edit_refused", status: "info", message: refusal });
    return log.result({ ok: false, message: refusal });
  }

  const content = fillPlaceholders(rawContent.replace(/\r\n?/g, "\n").trim(), namesOf(p));
  if (!content) return { ok: false, message: "A section cannot be empty. Write something, or mark it with [Needs input: ...]." };
  if (content.length > MAX_SECTION_CHARS) return { ok: false, message: `This section is too long: keep it under ${MAX_SECTION_CHARS.toLocaleString("en-GB")} characters.` };

  const section = sections.find((s) => s.id === sectionId);
  if (!section) return { ok: false, message: "This section does not exist." };
  if (section.content === content) return { ok: true, message: "No changes to save.", data: { approvalCleared: false } };

  // D34 / A8: an edit after submit or approval clears the approval and goes back to review.
  // This claim happens BEFORE the text is written, and only from the status we loaded. So if a Send
  // (approved -> sending) or an Approve (pending -> approved) lands first, the edit is refused and the
  // unapproved text never reaches a proposal that is being sent or was just approved (audit M1, L3).
  const clear = await clearApprovalFirst(db, p, user, section.key, "edited", log);
  if (!clear.ok) {
    if (clear.reason === "db") return { ok: false, message: "The database could not be reached, so the section was not saved. Your text is still in the box; try again in a minute.", code: "db_unreachable" };
    await log.event({ type: "edit_refused", status: "info", message: `Edit to ${section.key} refused: the proposal changed status while it was being saved.` });
    return log.result({ ok: false, message: "This proposal changed while you were editing (it may have been approved or sent). Copy your text, reload, and check before editing." });
  }
  const approvalCleared = clear.cleared;

  // Last-write check: only saves if nobody saved a newer version meanwhile (E20), and not while
  // Claude is revising this section (a lock older than LOCK_STALE_MS is left over from a crash).
  const version = expectedVersion + 1;
  const saved = await claim(() =>
    db.from("proposal_sections").update({ content, current_version: version, locked_at: null }).eq("id", sectionId).eq("current_version", expectedVersion).or(notLocked()).select("id"),
  );
  if (saved.kind === "db_error") {
    await log.event({ type: "edit_failed", status: "error", message: `Edit to ${section.key} not saved: the database could not be reached.`, detail: { code: "db_unreachable", error: saved.error } });
    return log.result({ ok: false, message: "The database could not be reached, so the section was not saved. Your text is still in the box; try again in a minute.", code: "db_unreachable" });
  }
  if (saved.kind === "none") {
    if (await sectionLocked(db, sectionId)) {
      await log.event({ type: "edit_conflict", status: "info", message: `Edit to ${section.key} refused: Claude was revising it.` });
      return log.result({ ok: false, message: "Claude is revising this section right now. Copy your text, wait for it to finish, then reload." });
    }
    await log.event({ type: "edit_conflict", status: "info", message: `Edit to ${section.key} refused: someone saved a newer version first.` });
    return log.result({ ok: false, message: "Someone else saved a newer version of this section while you were editing. Nothing was saved, and your text is still in the box." });
  }

  try {
    await write(() => db.from("section_versions").insert({ section_id: sectionId, version, content, source: "human_edit", created_by: user.id }).select("id").single());
  } catch (err) {
    await log.event({ type: "version_save_failed", status: "error", message: `Saved ${section.key}, but its history entry failed.`, detail: { error: err } });
  }

  await confirmTypedFacts(db, p, user, section, section.content, content, log);

  await log.event({
    type: "section_edited",
    status: "success",
    message: `${user.fullName} edited ${section.key.replace(/_/g, " ")} (version ${version}).`,
    detail: { section: section.key, version, characters: content.length },
  });
  return log.result({ ok: true, message: approvalCleared ? "Saved. The proposal is back in review because it changed after submission." : "Saved.", data: { approvalCleared } });
}

// ---------------------------------------------------------------- gap answers (D43, E3)

export const MAX_GAP_ANSWER_CHARS = 2000;

/** Answers one [Needs input] marker. Code only, no AI: it is a hand edit of that one spot. */
export async function answerGap(
  db: Db,
  user: CurrentUser,
  proposalId: string,
  sectionId: string,
  expectedVersion: number,
  marker: { raw: string; index: number },
  rawAnswer: string,
): Promise<Result<{ approvalCleared: boolean }>> {
  const answer = rawAnswer.replace(/\r\n?/g, "\n").trim();
  if (!answer) return { ok: false, message: "Write the answer first." };
  if (answer.length > MAX_GAP_ANSWER_CHARS) return { ok: false, message: `Keep the answer under ${MAX_GAP_ANSWER_CHARS} characters.` };
  if (findNeedsInput(answer).length) return { ok: false, message: "The answer cannot contain another [Needs input] marker." };
  const sections = await loadSections(db, proposalId);
  const section = sections.find((s) => s.id === sectionId);
  if (!section) return { ok: false, message: "This section does not exist." };
  if (section.current_version !== expectedVersion) return { ok: false, message: "This section changed since you opened the page. It now shows the latest text: check it, then answer again." };
  const next = answerMarker(section.content, marker, answer);
  if (next === null) return { ok: false, message: "That gap was already changed. Reload the page to see the latest text." };

  const saved = await editSection(db, user, proposalId, sectionId, next, expectedVersion);
  if (saved.ok) {
    const log = new Log(proposalId, user.id, db);
    await log.event({
      type: "gap_answered",
      status: "success",
      message: `${user.fullName} answered "${marker.raw.slice(0, 120)}" in ${section.key.replace(/_/g, " ")}.`,
      detail: { section: section.key, marker: marker.raw, answer: answer.slice(0, 500) },
    });
    return { ...saved, message: saved.data?.approvalCleared ? saved.message : "Gap filled." };
  }
  return saved;
}

// ---------------------------------------------------------------- history and restore (A7, E19)

/** Puts an earlier version back as a NEW version: history is never deleted. */
export async function restoreVersion(
  db: Db,
  user: CurrentUser,
  proposalId: string,
  sectionId: string,
  versionToRestore: number,
  expectedVersion: number,
): Promise<Result> {
  const log = new Log(proposalId, user.id, db);
  // Proposal and sections in one round trip (speed pass after the side-panel test).
  const [p, sections] = await Promise.all([loadProposal(db, proposalId), loadSections(db, proposalId)]);
  if (!p) return { ok: false, message: "This proposal does not exist." };
  const refusal = canEdit(actorOf(user), factsOf(p));
  if (refusal) {
    await log.event({ type: "restore_refused", status: "info", message: refusal });
    return log.result({ ok: false, message: refusal });
  }
  const section = sections.find((s) => s.id === sectionId);
  if (!section) return { ok: false, message: "This section does not exist." };
  const label = section.key.replace(/_/g, " ");
  if (section.current_version !== expectedVersion) return { ok: false, message: "This section changed since you opened its history. The list now shows the latest versions: choose again." };

  const { data: old, error: oldError } = await db
    .from("section_versions")
    .select("content")
    .eq("section_id", sectionId)
    .eq("version", versionToRestore)
    .maybeSingle();
  if (oldError) return { ok: false, message: "The history could not be read. Try again in a minute." };
  if (!old) return { ok: false, message: `Version ${versionToRestore} does not exist.` };
  const content = String(old.content);
  if (content === section.content) return { ok: true, message: "That version is already the current text." };

  const clear = await clearApprovalFirst(db, p, user, section.key, "restored an earlier version of", log);
  if (!clear.ok) {
    if (clear.reason === "db") return { ok: false, message: "The database could not be reached. The version was not restored. Try again in a minute.", code: "db_unreachable" };
    await log.event({ type: "restore_refused", status: "info", message: `Restore of ${label} refused: the proposal changed status meanwhile.` });
    return log.result({ ok: false, message: "This proposal changed meanwhile (it may have been approved or sent). The page now shows its latest state. Check it before restoring." });
  }

  const version = expectedVersion + 1;
  const restored = await claim(() =>
    db.from("proposal_sections").update({ content, current_version: version, locked_at: null }).eq("id", sectionId).eq("current_version", expectedVersion).or(notLocked()).select("id"),
  );
  if (restored.kind === "db_error") return { ok: false, message: "The database could not be reached. The version was not restored. Try again in a minute.", code: "db_unreachable" };
  if (restored.kind === "none") {
    await log.event({ type: "edit_conflict", status: "info", message: `Restore of ${label} refused: the section changed first.` });
    return log.result({ ok: false, message: "Someone changed this section, or Claude is revising it. The page now shows the latest text: check it, then try again." });
  }
  try {
    await write(() =>
      db
        .from("section_versions")
        .insert({ section_id: sectionId, version, content, source: "restore", instruction: `Restored from version ${versionToRestore}`, created_by: user.id })
        .select("id")
        .single(),
    );
  } catch (err) {
    await log.event({ type: "version_save_failed", status: "error", message: `Restored ${label}, but its history entry failed.`, detail: { error: err } });
  }
  await log.event({
    type: "section_restored",
    status: "success",
    message: `${user.fullName} restored ${label} to version ${versionToRestore} (saved as version ${version}).`,
    detail: { section: section.key, from_version: versionToRestore, version },
  });
  return log.result({
    ok: true,
    message: clear.cleared ? `Version ${versionToRestore} restored. The proposal is back in review because it changed after submission.` : `Version ${versionToRestore} restored.`,
  });
}

// ---------------------------------------------------------------- revise one section with Claude (R5, D43)

export const MIN_INSTRUCTION_CHARS = 3;

export async function regenerateSection(
  db: Db,
  user: CurrentUser,
  proposalId: string,
  sectionId: string,
  rawInstruction: string,
  makeAi: AiFactory,
): Promise<Result> {
  const log = new Log(proposalId, user.id, db);
  const instruction = rawInstruction.replace(/\r\n?/g, "\n").trim();
  if (instruction.length < MIN_INSTRUCTION_CHARS) return { ok: false, message: "Say what Claude should change in this section." };
  if (instruction.length > REVISE_MAX_INSTRUCTION) return { ok: false, message: `Keep the instruction under ${REVISE_MAX_INSTRUCTION} characters.` };

  // Proposal and sections in one round trip (speed pass after the side-panel test).
  const [p, sections] = await Promise.all([loadProposal(db, proposalId), loadSections(db, proposalId)]);
  if (!p) return { ok: false, message: "This proposal does not exist." };
  const refusal = canRegenerate(actorOf(user), factsOf(p));
  if (refusal) {
    await log.event({ type: "regenerate_refused", status: "info", message: refusal, detail: { status: p.status } });
    return log.result({ ok: false, message: refusal });
  }
  const section = sections.find((s) => s.id === sectionId);
  if (!section) return { ok: false, message: "This section does not exist." };
  const label = section.key.replace(/_/g, " ");

  // The section lock (rule 5): one revision at a time per section. A stale lock (crash) is taken over.
  const lockedAt = new Date().toISOString();
  const locked = await claim(() => db.from("proposal_sections").update({ locked_at: lockedAt }).eq("id", sectionId).eq("current_version", section.current_version).or(notLocked()).select("id"));
  if (locked.kind === "db_error") {
    await log.event({ type: "regeneration_failed", status: "error", message: `Revising ${label} could not start: the database could not be reached.`, detail: { code: "db_unreachable", error: locked.error } });
    return log.result({ ok: false, message: "The database could not be reached, so the revision did not start. Nothing was charged. Try again in a minute.", code: "db_unreachable" });
  }
  if (locked.kind === "none") {
    await log.event({ type: "regenerate_refused", status: "info", message: `Revise ${label} was clicked while it was already being revised or had just changed.` });
    return log.result({ ok: false, message: "This section is already being revised, or someone just changed it. Wait a moment and reload." });
  }
  const release = () => mustWrite("revise lock release", () => db.from("proposal_sections").update({ locked_at: null }).eq("id", sectionId).eq("locked_at", lockedAt).select("id"));

  // E18: on any failure the section keeps its text; only the lock is released.
  const fail = async (message: string, code: string, detail: Record<string, unknown> = {}) => {
    await release();
    await log.event({ type: "regeneration_failed", status: "error", message: `Revising ${label} failed: ${message}`, detail: { code, section: section.key, instruction, ...detail } });
    return log.result<undefined>({ ok: false, message: `${capitalise(label)} was not changed. ${message}`, code });
  };

  let ai: ReturnType<AiFactory>;
  try {
    // TEST MODE "ai_regenerate" (E18): Claude fails on every try; the section keeps its text.
    ai = (await takeFlag(db, "ai_regenerate", { proposalId, actorId: user.id })) ? testModeAi(makeAi) : makeAi();
  } catch {
    return fail("AI service not configured, contact an admin. Nothing was charged.", "not_configured");
  }
  const { data: materials, error: materialsError } = await db.from("supporting_materials").select("extracted_text").eq("proposal_id", proposalId).order("created_at");
  if (materialsError) return fail("Your supporting notes could not be loaded, so nothing was sent to Claude. Try again in a minute.", "materials_unreadable", { error: materialsError.message });
  const supportingText = (materials ?? []).map((m) => m.extracted_text as string).join("\n\n");

  await log.event({
    type: "regeneration_started",
    status: "info",
    message: `${user.fullName} asked Claude to revise ${label}: "${instruction.slice(0, 300)}"`,
    detail: { section: section.key, instruction, model: ai.model },
  });

  let result: Awaited<ReturnType<typeof reviseSection>>;
  try {
    result = await reviseSection({
      client: ai.client,
      model: ai.model,
      intake: p.intake,
      supportingText,
      sectionKey: section.key,
      currentContent: section.content,
      otherSections: sections.filter((s) => s.id !== sectionId).map((s) => ({ key: s.key, content: s.content })),
      instruction,
    });
  } catch (err) {
    return fail("An unexpected error stopped the revision. Try again.", "unexpected", { error: err });
  }
  await writeAiCalls(db, proposalId, user.id, result.calls, log, section.key);
  const spend = result.calls.reduce((sum, c) => sum + c.cost_usd, 0);
  if (!result.ok) return fail(result.message, result.errorCode, { cost_usd: spend });

  const content = fillPlaceholders(result.output.content.replace(/\r\n?/g, "\n").trim(), namesOf(p));
  if (!content) return fail("Claude returned an empty section.", "empty");
  if (content.length > MAX_SECTION_CHARS) return fail("Claude's text was too long for one section.", "too_long");

  // The proposal may have moved while Claude was writing (for example submitted, or sent). Read it
  // again; write only into a status that may still change (rule 5, E43).
  // A database error here must still release the lock and log, not escape as an unexplained crash.
  const fresh = await loadProposal(db, proposalId).catch(() => undefined);
  if (fresh === undefined) return fail("The database could not be reached to save the new text. Claude's answer is kept in the log; try again in a minute.", "db_unreachable");
  if (!fresh) return fail("The proposal could not be read again.", "reload_failed");
  const stillAllowed = canRegenerate(actorOf(user), factsOf(fresh));
  if (stillAllowed) return fail(`The proposal changed while Claude was writing (${stillAllowed})`, "status_changed");
  const clear = await clearApprovalFirst(db, fresh, user, section.key, "revised", log);
  if (!clear.ok) return fail("The proposal changed while Claude was writing, so the new text was not saved. The page now shows its latest state.", clear.reason === "db" ? "db_error" : "status_changed");

  // Write only while we still hold our own lock, and nobody saved a newer version meanwhile.
  const version = section.current_version + 1;
  const saved = await claim(() =>
    db.from("proposal_sections").update({ content, current_version: version, locked_at: null }).eq("id", sectionId).eq("current_version", section.current_version).eq("locked_at", lockedAt).select("id"),
  );
  if (saved.kind !== "claimed") {
    // A19: Claude's text is kept in ai_calls.output, so nothing is lost.
    return fail("The new text could not be saved. Claude's answer is kept in the log; try again.", saved.kind === "db_error" ? "save_failed" : "version_conflict");
  }
  try {
    await write(() => db.from("section_versions").insert({ section_id: sectionId, version, content, source: "ai_regenerate", instruction, created_by: user.id }).select("id").single());
  } catch (err) {
    await log.event({ type: "version_save_failed", status: "error", message: `Saved the revised ${label}, but its history entry failed.`, detail: { error: err } });
  }

  const markers = findNeedsInput(content).length;
  await log.event({
    type: "regeneration_succeeded",
    status: "success",
    message: `Claude revised ${label} (version ${version}) for ${user.fullName}. ${markers ? `${markers} ${markers === 1 ? "gap" : "gaps"} to fill. ` : ""}Estimated cost $${spend.toFixed(4)}.`,
    detail: { section: section.key, version, instruction, notes: result.output.gaps, used_supporting_material: result.output.used_supporting_material, cost_usd: spend, model: ai.model, repaired: result.repaired },
  });
  await logFactCheck(db, fresh, await loadSections(db, proposalId).catch(() => []), log, `revising ${label}`);

  const notice = clear.cleared ? " The proposal is back in review because it changed after approval." : "";
  return log.result({ ok: true, message: `${capitalise(label)} revised. Read the new text before you submit.${markers ? ` ${markers} ${markers === 1 ? "gap needs" : "gaps need"} your input.` : ""}${notice}` });
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------------------------------------------------------------- submit, approve, request changes

export async function submitForApproval(db: Db, user: CurrentUser, proposalId: string): Promise<Result> {
  const log = new Log(proposalId, user.id, db);
  // Proposal and sections in one round trip (speed pass after the side-panel test).
  const [p, sections] = await Promise.all([loadProposal(db, proposalId), loadSections(db, proposalId)]);
  if (!p) return { ok: false, message: "This proposal does not exist." };
  const gaps = sections.flatMap((s) => findNeedsInput(s.content));
  const { data: lastComment, error: commentError } = await db
    .from("approval_comments")
    .select("created_at")
    .eq("proposal_id", proposalId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (commentError) {
    await log.event({ type: "submit_refused", status: "error", message: "Submit refused: the approver's comments could not be read.", detail: { error: commentError.message } });
    return log.result({ ok: false, message: "Could not submit: the app could not check the approver's comments. Try again in a minute." });
  }
  // "Answered" means a new version was saved after the comment. updated_at alone is not enough:
  // taking a revision lock also moves it, even when the revision then fails.
  let latestVersionAt: string[] = [];
  if (lastComment?.created_at && sections.length) {
    const { data: latest, error: versionError } = await db
      .from("section_versions")
      .select("created_at")
      .in("section_id", sections.map((s) => s.id))
      .order("created_at", { ascending: false })
      .limit(1);
    if (versionError) return { ok: false, message: "Could not submit: the section history could not be read. Try again in a minute." };
    latestVersionAt = (latest ?? []).map((v) => String(v.created_at));
  }
  const unanswered = changesUnanswered(lastComment?.created_at, latestVersionAt);
  if (sections.some((s) => s.locked_at && Date.parse(s.locked_at) > Date.now() - LOCK_STALE_MS)) {
    await log.event({ type: "submit_refused", status: "info", message: "Submit refused: Claude was still revising a section." });
    return log.result({ ok: false, message: "Claude is still revising a section. Wait for it to finish, read the new text, then submit." });
  }
  // Fail closed: if the fact check cannot run, nothing is submitted (E25).
  const flags = await factFlagsNow(db, p, sections);
  if (!flags.ok) {
    await log.event({ type: "submit_refused", status: "error", message: "Submit refused: the fact check could not run." });
    return log.result({ ok: false, message: "Could not submit: the fact check could not run. Try again in a minute." });
  }
  const refusal = canSubmit(actorOf(user), factsOf(p), gaps.length, unanswered, flags.count);
  if (refusal) {
    await log.event({ type: "submit_refused", status: "info", message: flags.count && !gaps.length ? `${refusal} (${describeFlags(flags.list)})`.slice(0, 1900) : refusal, detail: { gaps, flags: flags.list } });
    return log.result({ ok: false, message: refusal });
  }
  const submitted = await claim(() => db.from("proposals").update({ status: "pending_approval" }).eq("id", proposalId).eq("status", "in_review").select("id"));
  if (submitted.kind === "db_error") {
    await log.event({ type: "submit_failed", status: "error", message: "Submit was not saved: the database could not be reached.", detail: { code: "db_unreachable", error: submitted.error } });
    return log.result({ ok: false, message: DB_UNREACHABLE, code: "db_unreachable" });
  }
  if (submitted.kind === "none") {
    await log.event({ type: "submit_refused", status: "info", message: "Submit refused: the proposal changed status meanwhile." });
    return log.result({ ok: false, message: "This proposal changed meanwhile. The page now shows its latest state." });
  }
  await log.event({ type: "submitted", status: "success", message: `${user.fullName} submitted the proposal for approval.` });
  return log.result({ ok: true, message: "Submitted" });
}

/**
 * `reviewedFingerprint`: the fingerprint of the text the approver had on screen. If the sections
 * changed after the page loaded, approval is refused, so nobody signs off text they did not read.
 */
export async function approveProposal(db: Db, user: CurrentUser, proposalId: string, reviewedFingerprint: string | null = null): Promise<Result> {
  const log = new Log(proposalId, user.id, db);
  // Both reads at once: one round trip instead of two (side-panel: Approve took over 7 s).
  const [p, sections] = await Promise.all([loadProposal(db, proposalId), loadSections(db, proposalId)]);
  if (!p) return { ok: false, message: "This proposal does not exist." };
  const refusal = canApprove(actorOf(user), factsOf(p));
  if (refusal) {
    await log.event({ type: "approve_refused", status: "info", message: refusal });
    return log.result({ ok: false, message: refusal });
  }
  if (sections.length !== SECTION_KEYS.length) return { ok: false, message: "This proposal is missing sections. Generate it again." };
  const gaps = sections.flatMap((s) => findNeedsInput(s.content));
  if (gaps.length) {
    await log.event({ type: "approve_refused", status: "info", message: `Approval refused: ${gaps.length} [Needs input] markers remain.` });
    return log.result({ ok: false, message: `Cannot approve: ${gaps.length} [Needs input] ${gaps.length === 1 ? "marker remains" : "markers remain"}.` });
  }

  const flags = await factFlagsNow(db, p, sections);
  if (!flags.ok || flags.count > 0) {
    const message = flags.ok
      ? `Cannot approve: ${flags.count} fact-check ${flags.count === 1 ? "flag is" : "flags are"} open (${describeFlags(flags.list)}). Request changes, or dismiss each with a reason.`
      : "Cannot approve: the fact check could not run. Try again in a minute.";
    await log.event({ type: "approve_refused", status: flags.ok ? "info" : "error", message: message.slice(0, 1900) });
    return log.result({ ok: false, message });
  }

  const fingerprint = contentFingerprint(sections);
  if (!reviewedFingerprint || reviewedFingerprint !== fingerprint) {
    await log.event({ type: "approve_refused", status: "info", message: "Approval refused: the text changed after the approver opened the page." });
    return log.result({ ok: false, message: "The proposal changed after you opened it. Reload the page and review the latest text before approving." });
  }
  // The lock (A9): only a proposal still waiting can be approved. The database also refuses self-approval (A2).
  // TEST MODE "approval" (PRD test 7): the approval write fails as if the database refused it.
  const forced = await takeFlag(db, "approval", { proposalId, actorId: user.id });
  const approved = forced
    ? ({ kind: "db_error", error: new TestModeFailure("approval", "TEST MODE: the database refused the approval.", { status: 503 }) } as const)
    : await claim(() =>
        db.from("proposals").update({ status: "approved", approved_by: user.id, approved_at: new Date().toISOString(), approved_fingerprint: fingerprint }).eq("id", proposalId).eq("status", "pending_approval").select("id"),
      );
  if (approved.kind === "db_error") {
    const message = "Approval was not saved, so nothing can be sent yet. The proposal is still waiting for approval. Try again in a minute.";
    await log.event({ type: "approve_failed", status: "error", message, detail: { code: "db_unreachable", error: approved.error, test_mode: forced } });
    return log.result({ ok: false, message, code: "db_unreachable" });
  }
  if (approved.kind === "none") {
    await log.event({ type: "approve_refused", status: "info", message: "Approval refused: the proposal was no longer waiting for approval." });
    return log.result({ ok: false, message: "This proposal is no longer waiting for approval. The page now shows its latest state." });
  }
  await log.event({ type: "approved", status: "success", message: `${user.fullName} approved the proposal.`, detail: { fingerprint: fingerprint.slice(0, 12) } });
  return log.result({ ok: true, message: "Approved" });
}

export async function requestChanges(db: Db, user: CurrentUser, proposalId: string, rawComment: string): Promise<Result> {
  const log = new Log(proposalId, user.id, db);
  const comment = rawComment.trim();
  // A quick reason on its own ("Pricing needs a change:") does not say what to fix (same rule as the dialog).
  if (!commentHasSubstance(comment)) return { ok: false, message: "Write what needs to change, so the salesperson knows what to fix.", code: "comment_required" };
  if (comment.length > MAX_COMMENT_CHARS) return { ok: false, message: `Keep the comment under ${MAX_COMMENT_CHARS} characters.` };
  const p = await loadProposal(db, proposalId);
  if (!p) return { ok: false, message: "This proposal does not exist." };
  const refusal = canRequestChanges(actorOf(user), factsOf(p));
  if (refusal) {
    await log.event({ type: "request_changes_refused", status: "info", message: refusal });
    return log.result({ ok: false, message: refusal });
  }
  // The comment is saved FIRST: before Phase 4a the status moved and a failed comment save was still
  // reported as success, so the salesperson got the proposal back with no idea what to fix.
  let commentId: string;
  try {
    const row = await write(() => db.from("approval_comments").insert({ proposal_id: proposalId, author_id: user.id, body: comment }).select("id").single());
    commentId = (row as { id: string }).id;
  } catch (err) {
    await log.event({ type: "request_changes_failed", status: "error", message: "Changes were not requested: the comment could not be saved.", detail: { code: "db_unreachable", error: err } });
    return log.result({ ok: false, message: "Your comment could not be saved, so nothing changed. Copy it, then try again in a minute.", code: "db_unreachable" });
  }
  const moved = await claim(() => db.from("proposals").update({ status: "in_review" }).eq("id", proposalId).eq("status", "pending_approval").select("id"));
  if (moved.kind !== "claimed") {
    // Take the comment back out, so it does not sit on a proposal that never went back to review.
    await mustWrite("orphan comment removal", () => db.from("approval_comments").delete().eq("id", commentId).select("id"));
    if (moved.kind === "db_error") {
      await log.event({ type: "request_changes_failed", status: "error", message: "Changes were not requested: the database could not be reached.", detail: { code: "db_unreachable", error: moved.error } });
      return log.result({ ok: false, message: "The database could not be reached, so nothing changed. Copy your comment, then try again in a minute.", code: "db_unreachable" });
    }
    return { ok: false, message: "This proposal is no longer waiting for approval. The page now shows its latest state." };
  }
  await log.event({ type: "changes_requested", status: "success", message: `${user.fullName} requested changes: "${comment.slice(0, 300)}"`, detail: { comment } });
  return log.result({ ok: true, message: "Changes requested" });
}

// ---------------------------------------------------------------- send

/**
 * The owning salesperson's login email, so the client's reply reaches a person. If Auth cannot be
 * reached the email still goes, with replies to the shared inbox, and that is logged (Phase 4a).
 */
async function ownerEmail(db: Db, userId: string): Promise<{ email?: string; problem?: string }> {
  try {
    const { data, error } = await db.auth.admin.getUserById(userId);
    if (error) return { problem: error.message ?? "lookup failed" };
    const email = data?.user?.email;
    return email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? { email } : { problem: "no valid email on the account" };
  } catch (err) {
    return { problem: err instanceof Error ? err.message : "lookup failed" };
  }
}

export async function sendToClient(
  db: Db,
  user: CurrentUser,
  proposalId: string,
  options: { appBaseUrl: string; confirmedNotSent?: boolean },
): Promise<Result> {
  const log = new Log(proposalId, user.id, db);
  // Proposal and sections in one round trip (speed pass after the side-panel test).
  const [p, sections] = await Promise.all([loadProposal(db, proposalId), loadSections(db, proposalId)]);
  if (!p) return { ok: false, message: "This proposal does not exist." };

  const refuse = async (message: string, detail: Record<string, unknown> = {}) => {
    await log.event({ type: "send_refused", status: "info", message, detail: { status: p.status, ...detail } });
    return log.result<undefined>({ ok: false, message });
  };

  // E22: never before approval. The server checks, not just the button.
  const refusal = canSend(actorOf(user), factsOf(p));
  if (refusal) return refuse(refusal);

  // Checked before the claim, the PDF and the delivery row, so a missing setting leaves nothing half-done.
  const mailConfig = mailSettings();
  if (!mailConfig.configured) {
    const message = "Email is not configured on the server (GMAIL_USER or GMAIL_APP_PASSWORD), contact an admin. Nothing was sent.";
    await log.event({ type: "send_not_configured", status: "error", message, detail: { code: "not_configured" } });
    return log.result({ ok: false, message, code: "not_configured" });
  }
  const recipient = mailConfig.override ?? p.client_email;

  const fingerprint = contentFingerprint(sections);
  if (!p.approved_fingerprint || fingerprint !== p.approved_fingerprint) {
    return refuse("The content changed after approval. It must be approved again before sending.", { reason: "fingerprint_mismatch" });
  }

  // CLAUDE.md rule 4: one email per approved version.
  const { data: deliveries, error: deliveriesError } = await db
    .from("deliveries")
    .select("id, status, approved_fingerprint, attempt, created_at")
    .eq("proposal_id", proposalId)
    .order("created_at", { ascending: false });
  // Fail closed: without the delivery history we cannot know whether this version already went out.
  if (deliveriesError) {
    await log.event({ type: "send_refused", status: "error", message: "Send refused: the delivery history could not be read.", detail: { error: deliveriesError.message } });
    return log.result({ ok: false, message: "Nothing was sent: the app could not check whether this proposal was already emailed. Try again in a minute." });
  }
  const list = deliveries ?? [];
  if (list.some((d) => d.status === "sent" && d.approved_fingerprint === fingerprint)) {
    return refuse("This approved version has already been emailed to the client. It will not be sent twice.", { reason: "already_sent" });
  }
  // "sending" left behind means an earlier attempt stopped part-way (a crash or timeout): the email may
  // have gone out, so it needs the same check as an uncertain result.
  if (list[0]?.status === "uncertain" || list[0]?.status === "sending") {
    if (!options.confirmedNotSent) {
      return refuse("The last send may have gone through. Check the koyaops Sent folder, then tick the confirmation to retry.", { reason: "uncertain_needs_confirmation" });
    }
    await log.event({ type: "resend_confirmed_not_sent", status: "info", message: `${user.fullName} confirmed the last email was not in the Sent folder.` });
  }

  const token = p.share_token ?? randomBytes(32).toString("base64url");
  // The lock (A9, E30): only one request can move the proposal into "sending".
  const claimed = await claim(() =>
    db.from("proposals").update({ status: "sending", share_token: token, last_error: null }).eq("id", proposalId).in("status", ["approved", "send_failed"]).eq("approved_fingerprint", fingerprint).select("id"),
  );
  if (claimed.kind === "db_error") {
    await log.event({ type: "send_failed_to_start", status: "error", message: "Send did not start: the database could not be reached. Nothing was sent.", detail: { code: "db_unreachable", error: claimed.error } });
    return log.result({ ok: false, message: "The database could not be reached, so nothing was sent. Try again in a minute.", code: "db_unreachable" });
  }
  if (claimed.kind === "none") {
    await log.event({ type: "send_refused", status: "info", message: "Send was clicked while this proposal was already being sent." });
    return log.result({ ok: false, message: "This proposal is already being sent. Wait a moment and reload." });
  }

  const attempt = list.length + 1;
  let deliveryId: string;
  try {
    const row = await write(() =>
      db
        .from("deliveries")
        .insert({ proposal_id: proposalId, approved_fingerprint: fingerprint, status: "sending", attempt, initiated_by: user.id })
        .select("id")
        .single(),
    );
    deliveryId = (row as { id: string }).id;
  } catch (err) {
    await mustWrite("send_failed after delivery insert", () =>
      db.from("proposals").update({ status: "send_failed", last_error: "Could not record the delivery. Nothing was sent." }).eq("id", proposalId).eq("status", "sending").select("id"),
    );
    await log.event({ type: "send_failed", status: "error", message: "Could not record the delivery, so nothing was sent.", detail: { error: err } });
    return log.result({ ok: false, message: "Nothing was sent: the delivery record could not be saved. Click Retry send." });
  }
  await log.event({ type: "send_started", status: "info", message: `${user.fullName} started sending (attempt ${attempt}).`, detail: { attempt } });

  const failSend = async (outcome: "failed" | "uncertain", code: string, message: string, type: string) => {
    const deliveryMarked = await mustWrite(`delivery ${outcome}`, () => db.from("deliveries").update({ status: outcome, error_code: code }).eq("id", deliveryId).select("id"));
    if (!deliveryMarked) {
      await log.event({ type: "delivery_update_failed", status: "error", message: `The delivery record could not be marked ${outcome}.` });
    }
    // If this write also fails the proposal stays in "sending"; the stuck check moves it to send_failed.
    await mustWrite("send_failed", () => db.from("proposals").update({ status: "send_failed", last_error: message }).eq("id", proposalId).eq("status", "sending").select("id"));
    await log.event({ type, status: "error", message, detail: { code, outcome, attempt } });
    return log.result<undefined>({ ok: false, message, code });
  };

  // 1. The PDF (built from the approved content, D32).
  const byKey = Object.fromEntries(sections.map((s) => [s.key, s.content])) as Record<SectionKey, string>;
  let pdf: Buffer;
  try {
    // TEST MODE "pdf" (E28, PRD test 7): the renderer fails before any email is attempted.
    if (await takeFlag(db, "pdf", { proposalId, actorId: user.id })) throw new TestModeFailure("pdf", "TEST MODE: the PDF renderer failed.");
    pdf = await renderProposalPdf({
      clientName: p.client_name,
      companyName: p.company_name,
      salespersonName: p.salesperson_name,
      callDate: formatCallDate(p.date_of_call),
      approvedOn: p.approved_at ? formatCallDate(p.approved_at.slice(0, 10)) : null,
      sections: byKey,
    });
  } catch (err) {
    await log.event({ type: "pdf_failed", status: "error", message: "The PDF could not be created.", detail: { error: err } });
    return failSend("failed", "pdf_failed", "The PDF could not be created, so nothing was emailed. Click Retry send.", "send_failed");
  }
  await log.event({ type: "pdf_created", status: "success", message: `PDF created (${Math.round(pdf.length / 1024)} KB).` });

  // 2. The email (template from the brief, R7).
  const link = `${options.appBaseUrl.replace(/\/+$/, "")}/p/${token}`;
  const emailInput = { clientName: p.client_name, companyName: p.company_name, salespersonName: p.salesperson_name, proposalLink: link };
  const owner = await ownerEmail(db, p.created_by);
  if (owner.problem) {
    await log.event({ type: "reply_to_missing", status: "error", message: "The salesperson's email could not be looked up, so client replies will go to the shared koyaops inbox.", detail: { problem: owner.problem } });
  }
  if (mailConfig.override) {
    await log.event({ type: "test_inbox_used", status: "info", message: sameAddress(mailConfig.override, p.client_email) ? `Test inbox is on: this email goes to ${mailConfig.override}.` : `Test inbox is on: this email goes to ${mailConfig.override}, not ${p.client_email}.`, detail: { to: mailConfig.override, typed_address: p.client_email } });
  }
  // TEST MODE "smtp" (PRD test 7) and "smtp_uncertain" (E39): the same result shapes the real mailer
  // returns, without contacting Gmail, so the real failure path runs and no email is sent.
  const forcedMail: MailResult | null = (await takeFlag(db, "smtp", { proposalId, actorId: user.id }))
    ? { ok: false, outcome: "failed", code: "test_mode_refused", attempts: 1, message: "TEST MODE: the email server refused the message before sending. Nothing was sent. Retry is safe." }
    : (await takeFlag(db, "smtp_uncertain", { proposalId, actorId: user.id }))
      ? { ok: false, outcome: "uncertain", code: "test_mode_timeout", attempts: 1, message: "TEST MODE: the email server stopped responding while sending. The email may have been sent: check the koyaops Sent folder before retrying." }
      : null;
  const mail = forcedMail ?? await sendMail({
    to: recipient,
    replyTo: owner.email,
    subject: clientEmailSubject(emailInput),
    text: clientEmailText(emailInput),
    html: clientEmailHtml(emailInput),
    attachments: [{ filename: pdfFilename(p.company_name), content: pdf, contentType: "application/pdf" }],
  });
  if (!mail.ok) {
    return failSend(mail.outcome, mail.code, mail.message, mail.outcome === "uncertain" ? "email_uncertain" : "email_failed");
  }

  // 3. Mark sent. The partial unique index allows one sent delivery per approved version.
  const now = new Date();
  const expires = new Date(now.getTime() + LINK_LIFETIME_DAYS * 24 * 60 * 60 * 1000);
  const deliverySent = await mustWrite("delivery sent", () => db.from("deliveries").update({ status: "sent", smtp_message_id: mail.messageId }).eq("id", deliveryId).select("id"));
  if (!deliverySent) {
    // The email went out. The proposal status below still guards against a second send; this is for the log.
    await log.event({ type: "delivery_update_failed", status: "error", message: "The email was sent but its delivery record could not be marked sent." });
  }
  const sent = await claim(() =>
    db.from("proposals").update({ status: "sent", sent_at: now.toISOString(), expires_at: expires.toISOString(), last_error: null }).eq("id", proposalId).eq("status", "sending").select("id"),
  );
  const replyNote = owner.problem ? " Client replies will go to the shared koyaops inbox." : "";
  await log.event({
    type: "email_sent",
    status: "success",
    message: `Emailed to ${recipient}${mailConfig.override ? (sameAddress(mailConfig.override, p.client_email) ? " (test inbox)" : ` (test inbox; typed address ${p.client_email})`) : ""} with the PDF attached (attempt ${attempt}). Link expires ${formatCallDate(expires.toISOString().slice(0, 10))}.${replyNote}`,
    detail: { to: recipient, typed_address: p.client_email, test_inbox: Boolean(mailConfig.override), message_id: mail.messageId, smtp_attempts: mail.attempts, expires_at: expires.toISOString() },
  });
  if (sent.kind !== "claimed") {
    // The stuck check sees the "sent" delivery and finishes the move to sent.
    await log.event({ type: "status_update_failed", status: "error", message: "The email was sent but the status could not be set to sent.", detail: { error: sent.kind === "db_error" ? sent.error : "status changed" } });
    return log.result({ ok: true, message: "Sent, but the status could not be updated. Reload the page; do not send again." });
  }
  return log.result({ ok: true, message: mailConfig.override ? `Sent to the test inbox (${mailConfig.override}).${replyNote}` : `Sent${replyNote ? `.${replyNote}` : ""}` });
}

// ---------------------------------------------------------------- client link (A12, A25, E33, E45)

export type LinkOp = "revoke" | "restore" | "extend";

export async function manageClientLink(db: Db, user: CurrentUser, proposalId: string, op: LinkOp): Promise<Result> {
  const log = new Log(proposalId, user.id, db);
  const p = await loadProposal(db, proposalId);
  if (!p) return { ok: false, message: "This proposal does not exist." };
  const refusal = canManageLink(actorOf(user), factsOf(p));
  if (refusal) {
    await log.event({ type: "link_change_refused", status: "info", message: refusal, detail: { op } });
    return log.result({ ok: false, message: refusal });
  }

  if (op === "revoke") {
    const { data, error } = await db.from("proposals").update({ share_revoked: true }).eq("id", proposalId).eq("status", "sent").eq("share_revoked", false).select("id");
    if (error) return { ok: false, message: "The link could not be revoked (database error). Try again." };
    if (!data || data.length === 0) return { ok: true, message: "The link was already revoked." };
    await log.event({ type: "link_revoked", status: "success", message: `${user.fullName} revoked the client link. The client now sees "This link is no longer active".` });
    return log.result({ ok: true, message: "Link revoked" });
  }

  if (op === "restore") {
    const { data, error } = await db.from("proposals").update({ share_revoked: false }).eq("id", proposalId).eq("status", "sent").eq("share_revoked", true).select("id");
    if (error) return { ok: false, message: "The link could not be restored (database error). Try again." };
    if (!data || data.length === 0) return { ok: true, message: "The link was already active." };
    const expired = p.expires_at ? Date.parse(p.expires_at) <= Date.now() : false;
    await log.event({ type: "link_restored", status: "success", message: `${user.fullName} restored the client link.${expired ? " It has expired, so extend it too." : ""}` });
    return log.result({ ok: true, message: expired ? "Link restored, but it has expired: extend it so the client can open it." : "Link restored" });
  }

  // Extend: LINK_LIFETIME_DAYS more, counted from the current expiry, or from now if it has already
  // passed. (It used to count from now, so extending a fresh link did nothing: side-panel finding.)
  // The same link keeps working; nothing is re-sent. Capped at a year from now.
  const expires = extendedExpiry(p.expires_at, new Date());
  if (!expires) return log.result({ ok: false, message: "The link is already open for a year, the most it can be." });
  let update = db.from("proposals").update({ expires_at: expires.toISOString() }).eq("id", proposalId).eq("status", "sent");
  // Only if nobody changed the expiry since this page loaded, so two clicks add 30 days each, never 60 by accident.
  update = p.expires_at ? update.eq("expires_at", p.expires_at) : update.is("expires_at", null);
  const { data, error } = await update.select("id");
  if (error || !data || data.length === 0) return { ok: false, message: "The link could not be extended. Try again in a minute." };
  await log.event({
    type: "link_extended",
    status: "success",
    message: `${user.fullName} extended the client link until ${formatCallDate(expires.toISOString().slice(0, 10))}.${p.share_revoked ? " It is still revoked; restore it for the client to open it." : ""}`,
    detail: { expires_at: expires.toISOString(), previous: p.expires_at },
  });
  return log.result({ ok: true, message: `Link open until ${formatCallDate(expires.toISOString().slice(0, 10))}` });
}

// ---------------------------------------------------------------- standard terms (D42)

/** `expectedUpdatedAt`: when the admin opened this term. The save only lands if nobody saved it since. */
export type TermInput = { id: string | null; label: string; body: string; position: number; active: boolean; expectedUpdatedAt?: string | null };

/** Admins only. Terms are offered on the intake and count as inputs for the fact check. */
export async function saveStandardTerm(db: Db, user: CurrentUser, input: TermInput): Promise<Result> {
  const log = new Log(null, user.id, db);
  if (!user.isAdmin) {
    await log.event({ type: "terms_refused", status: "info", message: `${user.fullName} tried to change the standard terms without admin rights.` });
    return log.result({ ok: false, message: "Only an admin can change the standard terms." });
  }
  const label = input.label.replace(/\s+/g, " ").trim();
  const body = input.body.replace(/\r\n?/g, "\n").trim();
  if (!label || label.length > 60) return { ok: false, message: "Give the term a short name (up to 60 characters)." };
  if (!body || body.length > 500) return { ok: false, message: "Write the term in up to 500 characters." };
  if (!Number.isInteger(input.position) || input.position < 1 || input.position > 50) return { ok: false, message: "The order must be a number from 1 to 50." };
  const row = { label, body, position: input.position, active: input.active, updated_by: user.id };

  // Two admins editing one term: the second save is refused instead of silently replacing the first
  // (the same rule as section edits, E20; side-panel 12.1).
  const { data, error } = input.id
    ? input.expectedUpdatedAt
      ? await db.from("standard_terms").update(row).eq("id", input.id).eq("updated_at", input.expectedUpdatedAt).select("id")
      : await db.from("standard_terms").update(row).eq("id", input.id).select("id")
    : await db.from("standard_terms").insert(row).select("id");
  if (!error && input.id && input.expectedUpdatedAt && Array.isArray(data) && data.length === 0) {
    await log.event({ type: "terms_conflict", status: "info", message: `${user.fullName}'s change to "${label}" was refused: another admin saved it first.` });
    return log.result({ ok: false, message: "Another admin saved this term while you were editing. Nothing was saved; your text is still in the boxes." });
  }
  if (error || !data || data.length === 0) {
    await log.event({ type: "terms_update_failed", status: "error", message: `Could not save the standard term "${label}".`, detail: { error: error?.message } });
    return log.result({ ok: false, message: "The term could not be saved. Reload the page and try again." });
  }
  await log.event({
    type: "terms_updated",
    status: "success",
    message: `${user.fullName} ${input.id ? "updated" : "added"} the standard term "${label}"${input.active ? "" : " (switched off)"}.`,
    detail: { label, body, position: input.position, active: input.active },
  });
  return log.result({ ok: true, message: input.id ? "Term saved" : "Term added" });
}
