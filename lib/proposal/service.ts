// Every proposal step (Phase 2). Each function:
//  1. gets the already-checked signed-in user (CLAUDE.md rule 3; the server action checks first),
//  2. re-checks the role and status rules from rules.ts (never trusts the button),
//  3. claims the work with a conditional update (UPDATE ... WHERE <expected state> RETURNING,
//     rule 5), so a double click or a second tab does nothing,
//  4. writes an event for success, refusal and failure (rule 6).
// Writes use the secret-key client (D17); signed-in users can only read.
import "server-only";
import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CurrentUser } from "@/lib/auth";
import { logEvent, type EventInput } from "@/lib/events";
import { withRetry } from "@/lib/retry";
import { generateProposal, type CallRecord, type MessagesClient } from "@/lib/ai/generate";
import type { Intake } from "@/lib/intake";
import { isProposalStatus, type ProposalStatus } from "@/lib/status";
import { clientEmailHtml, clientEmailSubject, clientEmailText } from "@/lib/email/client-email";
import { sendMail } from "@/lib/email/send";
import { pdfFilename, renderProposalPdf } from "@/lib/pdf/proposal-pdf";
import { contentFingerprint } from "./fingerprint";
import { fillPlaceholders, formatCallDate, type NameFacts } from "./placeholders";
import { commentHasSubstance } from "./comment-reasons";
import { canApprove, canDismissFlag, changesUnanswered, canEdit, canGenerate, canRequestChanges, canSend, canSubmit, type Actor, type ProposalFacts } from "./rules";
import { checkText, keyOf, newFactKeys } from "./fact-check";
import { countFlags, flagsFor, loadFactContext, type SectionFlags } from "./fact-context";
import { findNeedsInput, isSectionKey, SECTION_KEYS, sectionPosition, type SectionKey } from "./sections";

export type Db = SupabaseClient;
export type Result<T = undefined> =
  | { ok: true; message: string; data?: T; loggingFailed?: boolean }
  | { ok: false; message: string; code?: string; loggingFailed?: boolean };

export const LINK_LIFETIME_DAYS = 30; // A25: client links expire 30 days after sending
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

export type SectionRow = { id: string; key: SectionKey; position: number; content: string; current_version: number; updated_at: string };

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
  constructor(private readonly proposalId: string | null, private readonly actorId: string) {}
  async event(e: Omit<EventInput, "proposalId" | "actorId">) {
    const r = await logEvent({ ...e, proposalId: this.proposalId, actorId: this.actorId });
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
    .select("id, key, position, content, current_version, updated_at")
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
  const log = new Log(proposalId, user.id);
  const reason = rawReason.trim();
  if (reason.length < 5) return { ok: false, message: "Write why this value is right (at least a few words), so the approver can see it." };
  if (reason.length > 500) return { ok: false, message: "Keep the reason under 500 characters." };
  const p = await loadProposal(db, proposalId);
  if (!p) return { ok: false, message: "This proposal does not exist." };
  const refusal = canDismissFlag(actorOf(user), factsOf(p));
  if (refusal) {
    await log.event({ type: "fact_dismiss_refused", status: "info", message: refusal });
    return log.result({ ok: false, message: refusal });
  }
  const sections = await loadSections(db, proposalId);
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

export async function createProposal(db: Db, user: CurrentUser, intake: Intake, supportingText: string): Promise<Result<{ id: string }>> {
  const log = new Log(null, user.id);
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

  const plog = new Log(id, user.id);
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
  return plog.result({ ok: true, message: "Proposal saved.", data: { id } });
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

export type AiFactory = () => { client: MessagesClient; model: string };

export async function generateDraft(db: Db, user: CurrentUser, proposalId: string, makeAi: AiFactory): Promise<Result> {
  const log = new Log(proposalId, user.id);
  const p = await loadProposal(db, proposalId);
  if (!p) return { ok: false, message: "This proposal does not exist." };

  const refusal = canGenerate(actorOf(user), factsOf(p));
  if (refusal) {
    await log.event({ type: "generate_refused", status: "info", message: refusal, detail: { status: p.status } });
    return log.result({ ok: false, message: refusal });
  }

  // The run lock (A9, E14): only one request can move the proposal into "generating".
  const { data: claimed, error: claimError } = await db
    .from("proposals")
    .update({ status: "generating", last_error: null })
    .eq("id", proposalId)
    .in("status", ["draft", "generation_failed"])
    .select("id");
  if (claimError) return { ok: false, message: "Could not start generating (database error). Try again." };
  if (!claimed || claimed.length === 0) {
    await log.event({ type: "generate_refused", status: "info", message: "Generate was clicked while a draft was already being generated." });
    return log.result({ ok: false, message: "A draft is already being generated for this proposal. Wait for it to finish." });
  }


  const { data: materials } = await db.from("supporting_materials").select("extracted_text").eq("proposal_id", proposalId).order("created_at");
  const supportingText = (materials ?? []).map((m) => m.extracted_text as string).join("\n\n");

  const fail = async (message: string, code: string, detail: Record<string, unknown>) => {
    await db.from("proposals").update({ status: "generation_failed", last_error: message }).eq("id", proposalId).eq("status", "generating");
    await log.event({ type: "generation_failed", status: "error", message, detail: { code, ...detail } });
    return log.result<undefined>({ ok: false, message, code });
  };

  let ai: ReturnType<AiFactory>;
  try {
    ai = makeAi();
  } catch {
    // E13: no key configured. Nothing was sent to Claude, nothing was charged.
    return fail("AI service not configured, contact an admin. Nothing was charged.", "not_configured", {});
  }
  await log.event({ type: "generation_started", status: "info", message: `Generating the draft with ${ai.model}.` });

  let result: Awaited<ReturnType<typeof generateProposal>>;
  try {
    result = await generateProposal({ client: ai.client, model: ai.model, intake: p.intake, supportingText });
  } catch (err) {
    return fail("The draft could not be generated because of an unexpected error. Click Retry.", "unexpected", { error: err });
  }
  await writeAiCalls(db, proposalId, user.id, result.calls, log);

  const spend = result.calls.reduce((sum, c) => sum + c.cost_usd, 0);
  if (!result.ok) return fail(result.message, result.errorCode, { calls: result.calls.length, cost_usd: spend });

  // Save the 7 sections, names filled in by code (D36), each as version 1 (or the next version).
  const names = namesOf(p);
  try {
    const existing = await loadSections(db, proposalId);
    for (const key of SECTION_KEYS) {
      const content = fillPlaceholders(result.output.sections[key], names);
      const current = existing.find((s) => s.key === key);
      const version = (current?.current_version ?? 0) + 1;
      const section = current
        ? await write(() => db.from("proposal_sections").update({ content, current_version: version, locked_at: null }).eq("id", current.id).select("id").single())
        : await write(() =>
            db.from("proposal_sections").insert({ proposal_id: proposalId, key, position: sectionPosition(key), content, current_version: version }).select("id").single(),
          );
      await write(() =>
        db
          .from("section_versions")
          .insert({ section_id: (section as { id: string }).id, version, content, source: "ai_generate", created_by: user.id })
          .select("id")
          .single(),
      );
    }
  } catch (err) {
    // A19: the raw model output is kept in ai_calls.output, so nothing is lost.
    return fail("The draft was written but could not be saved. The AI output is kept; click Retry.", "save_failed", { error: err });
  }

  const { data: done } = await db.from("proposals").update({ status: "in_review", last_error: null }).eq("id", proposalId).eq("status", "generating").select("id");
  if (!done || done.length === 0) {
    return fail("The draft was saved but the status could not be updated. Reload the page.", "status_update_failed", {});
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

// ---------------------------------------------------------------- edit

export async function editSection(
  db: Db,
  user: CurrentUser,
  proposalId: string,
  sectionId: string,
  rawContent: string,
  expectedVersion: number,
): Promise<Result<{ approvalCleared: boolean }>> {
  const log = new Log(proposalId, user.id);
  const p = await loadProposal(db, proposalId);
  if (!p) return { ok: false, message: "This proposal does not exist." };
  const refusal = canEdit(actorOf(user), factsOf(p));
  if (refusal) {
    await log.event({ type: "edit_refused", status: "info", message: refusal });
    return log.result({ ok: false, message: refusal });
  }

  const content = fillPlaceholders(rawContent.replace(/\r\n?/g, "\n").trim(), namesOf(p));
  if (!content) return { ok: false, message: "A section cannot be empty. Write something, or mark it with [Needs input: ...]." };
  if (content.length > MAX_SECTION_CHARS) return { ok: false, message: `This section is too long: keep it under ${MAX_SECTION_CHARS.toLocaleString("en-GB")} characters.` };

  const sections = await loadSections(db, proposalId);
  const section = sections.find((s) => s.id === sectionId);
  if (!section) return { ok: false, message: "This section does not exist." };
  if (section.content === content) return { ok: true, message: "No changes to save.", data: { approvalCleared: false } };

  // D34 / A8: an edit after submit or approval clears the approval and goes back to review.
  // This claim happens BEFORE the text is written, and only from the status we loaded. So if a Send
  // (approved -> sending) or an Approve (pending -> approved) lands first, the edit is refused and the
  // unapproved text never reaches a proposal that is being sent or was just approved (audit M1, L3).
  let approvalCleared = false;
  if (p.status === "pending_approval" || p.status === "approved" || p.status === "send_failed") {
    const { data: cleared, error: clearError } = await db
      .from("proposals")
      .update({ status: "in_review", approved_by: null, approved_at: null, approved_fingerprint: null })
      .eq("id", proposalId)
      .eq("status", p.status)
      .select("id");
    if (clearError) return { ok: false, message: "The section could not be saved (database error). Your text is still in the box; try again." };
    if (!cleared || cleared.length === 0) {
      await log.event({ type: "edit_refused", status: "info", message: `Edit to ${section.key} refused: the proposal changed status while it was being saved.` });
      return log.result({ ok: false, message: "This proposal changed while you were editing (it may have been approved or sent). Copy your text, reload, and check before editing." });
    }
    approvalCleared = true;
    await log.event({
      type: "approval_cleared",
      status: "info",
      message: `${user.fullName} edited ${section.key.replace(/_/g, " ")} after it was ${p.status === "pending_approval" ? "submitted" : "approved"}, so it is back in review.`,
      detail: { previous_status: p.status },
    });
  }

  // Last-write check: only saves if nobody saved a newer version meanwhile (E20).
  const version = expectedVersion + 1;
  const { data: claimed, error } = await db
    .from("proposal_sections")
    .update({ content, current_version: version })
    .eq("id", sectionId)
    .eq("current_version", expectedVersion)
    .is("locked_at", null)
    .select("id");
  if (error) return { ok: false, message: "The section could not be saved (database error). Your text is still in the box; try again." };
  if (!claimed || claimed.length === 0) {
    await log.event({ type: "edit_conflict", status: "info", message: `Edit to ${section.key} refused: someone saved a newer version first.` });
    return log.result({ ok: false, message: "Someone else changed this section since you opened it. Copy your text, reload, and apply it again." });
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

// ---------------------------------------------------------------- submit, approve, request changes

export async function submitForApproval(db: Db, user: CurrentUser, proposalId: string): Promise<Result> {
  const log = new Log(proposalId, user.id);
  const p = await loadProposal(db, proposalId);
  if (!p) return { ok: false, message: "This proposal does not exist." };
  const sections = await loadSections(db, proposalId);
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
  const unanswered = changesUnanswered(lastComment?.created_at, sections.map((s) => s.updated_at));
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
  const { data } = await db.from("proposals").update({ status: "pending_approval" }).eq("id", proposalId).eq("status", "in_review").select("id");
  if (!data || data.length === 0) return { ok: false, message: "This proposal changed meanwhile. Reload the page." };
  await log.event({ type: "submitted", status: "success", message: `${user.fullName} submitted the proposal for approval.` });
  return log.result({ ok: true, message: "Submitted" });
}

/**
 * `reviewedFingerprint`: the fingerprint of the text the approver had on screen. If the sections
 * changed after the page loaded, approval is refused, so nobody signs off text they did not read.
 */
export async function approveProposal(db: Db, user: CurrentUser, proposalId: string, reviewedFingerprint: string | null = null): Promise<Result> {
  const log = new Log(proposalId, user.id);
  const p = await loadProposal(db, proposalId);
  if (!p) return { ok: false, message: "This proposal does not exist." };
  const refusal = canApprove(actorOf(user), factsOf(p));
  if (refusal) {
    await log.event({ type: "approve_refused", status: "info", message: refusal });
    return log.result({ ok: false, message: refusal });
  }
  const sections = await loadSections(db, proposalId);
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
  const { data, error } = await db
    .from("proposals")
    .update({ status: "approved", approved_by: user.id, approved_at: new Date().toISOString(), approved_fingerprint: fingerprint })
    .eq("id", proposalId)
    .eq("status", "pending_approval")
    .select("id");
  if (error) {
    await log.event({ type: "approve_failed", status: "error", message: "Approval could not be saved.", detail: { error: error.message } });
    return log.result({ ok: false, message: "Approval could not be saved. Reload and try again." });
  }
  if (!data || data.length === 0) return { ok: false, message: "This proposal is no longer waiting for approval. Reload the page." };
  await log.event({ type: "approved", status: "success", message: `${user.fullName} approved the proposal.`, detail: { fingerprint: fingerprint.slice(0, 12) } });
  return log.result({ ok: true, message: "Approved" });
}

export async function requestChanges(db: Db, user: CurrentUser, proposalId: string, rawComment: string): Promise<Result> {
  const log = new Log(proposalId, user.id);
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
  const { data } = await db.from("proposals").update({ status: "in_review" }).eq("id", proposalId).eq("status", "pending_approval").select("id");
  if (!data || data.length === 0) return { ok: false, message: "This proposal is no longer waiting for approval. Reload the page." };
  try {
    await write(() => db.from("approval_comments").insert({ proposal_id: proposalId, author_id: user.id, body: comment }).select("id").single());
  } catch (err) {
    await log.event({ type: "comment_save_failed", status: "error", message: "Changes were requested but the comment could not be saved.", detail: { error: err } });
  }
  await log.event({ type: "changes_requested", status: "success", message: `${user.fullName} requested changes: "${comment.slice(0, 300)}"`, detail: { comment } });
  return log.result({ ok: true, message: "Changes requested" });
}

// ---------------------------------------------------------------- send

export async function sendToClient(
  db: Db,
  user: CurrentUser,
  proposalId: string,
  options: { appBaseUrl: string; confirmedNotSent?: boolean },
): Promise<Result> {
  const log = new Log(proposalId, user.id);
  const p = await loadProposal(db, proposalId);
  if (!p) return { ok: false, message: "This proposal does not exist." };

  const refuse = async (message: string, detail: Record<string, unknown> = {}) => {
    await log.event({ type: "send_refused", status: "info", message, detail: { status: p.status, ...detail } });
    return log.result<undefined>({ ok: false, message });
  };

  // E22: never before approval. The server checks, not just the button.
  const refusal = canSend(actorOf(user), factsOf(p));
  if (refusal) return refuse(refusal);

  const sections = await loadSections(db, proposalId);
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
  const { data: claimed } = await db
    .from("proposals")
    .update({ status: "sending", share_token: token, last_error: null })
    .eq("id", proposalId)
    .in("status", ["approved", "send_failed"])
    .eq("approved_fingerprint", fingerprint)
    .select("id");
  if (!claimed || claimed.length === 0) {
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
    await db.from("proposals").update({ status: "send_failed", last_error: "Could not record the delivery. Nothing was sent." }).eq("id", proposalId).eq("status", "sending");
    await log.event({ type: "send_failed", status: "error", message: "Could not record the delivery, so nothing was sent.", detail: { error: err } });
    return log.result({ ok: false, message: "Nothing was sent: the delivery record could not be saved. Click Retry." });
  }
  await log.event({ type: "send_started", status: "info", message: `${user.fullName} started sending (attempt ${attempt}).`, detail: { attempt } });

  const failSend = async (outcome: "failed" | "uncertain", code: string, message: string, type: string) => {
    const { error: deliveryError } = await db.from("deliveries").update({ status: outcome, error_code: code }).eq("id", deliveryId);
    if (deliveryError) {
      await log.event({ type: "delivery_update_failed", status: "error", message: `The delivery record could not be marked ${outcome}.`, detail: { error: deliveryError.message } });
    }
    await db.from("proposals").update({ status: "send_failed", last_error: message }).eq("id", proposalId).eq("status", "sending");
    await log.event({ type, status: "error", message, detail: { code, outcome, attempt } });
    return log.result<undefined>({ ok: false, message, code });
  };

  // 1. The PDF (built from the approved content, D32).
  const byKey = Object.fromEntries(sections.map((s) => [s.key, s.content])) as Record<SectionKey, string>;
  let pdf: Buffer;
  try {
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
    return failSend("failed", "pdf_failed", "The PDF could not be created, so nothing was emailed. Click Retry.", "send_failed");
  }
  await log.event({ type: "pdf_created", status: "success", message: `PDF created (${Math.round(pdf.length / 1024)} KB).` });

  // 2. The email (template from the brief, R7).
  const link = `${options.appBaseUrl.replace(/\/+$/, "")}/p/${token}`;
  const emailInput = { clientName: p.client_name, companyName: p.company_name, salespersonName: p.salesperson_name, proposalLink: link };
  const mail = await sendMail({
    to: p.client_email,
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
  const { error: deliverySentError } = await db.from("deliveries").update({ status: "sent", smtp_message_id: mail.messageId }).eq("id", deliveryId);
  if (deliverySentError) {
    // The email went out. The proposal status below still guards against a second send; this is for the log.
    await log.event({ type: "delivery_update_failed", status: "error", message: "The email was sent but its delivery record could not be marked sent.", detail: { error: deliverySentError.message } });
  }
  const { data: sent, error: sentError } = await db
    .from("proposals")
    .update({ status: "sent", sent_at: now.toISOString(), expires_at: expires.toISOString(), last_error: null })
    .eq("id", proposalId)
    .eq("status", "sending")
    .select("id");
  await log.event({
    type: "email_sent",
    status: "success",
    message: `Emailed to ${p.client_email} with the PDF attached (attempt ${attempt}). Link expires ${formatCallDate(expires.toISOString().slice(0, 10))}.`,
    detail: { to: p.client_email, message_id: mail.messageId, smtp_attempts: mail.attempts, expires_at: expires.toISOString() },
  });
  if (sentError || !sent || sent.length === 0) {
    await log.event({ type: "status_update_failed", status: "error", message: "The email was sent but the status could not be set to sent.", detail: { error: sentError?.message } });
    return log.result({ ok: true, message: "Sent, but the status could not be updated. Reload the page; do not send again." });
  }
  return log.result({ ok: true, message: "Sent" });
}
