"use server";

// Server actions for proposals. Each one checks the signed-in user FIRST (CLAUDE.md rule 3,
// E26), then hands over to lib/proposal/service.ts, which re-checks the role and status.
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { PROPOSAL_ROLES, authorizeAction } from "@/lib/auth";
import { makeClaude } from "@/lib/ai/client";
import { appEnv } from "@/lib/env";
import { normaliseLineBreaks, parseIntakeForm, type FieldErrors } from "@/lib/intake";
import {
  answerGap,
  approveProposal,
  createProposal,
  dismissFactFlag,
  editSection,
  fillIntakeFromDocument,
  manageClientLink,
  generateDraft,
  recoverDraft,
  regenerateSection,
  requestChanges,
  saveStandardTerm,
  restoreVersion,
  sendToClient,
  submitForApproval,
  type Result,
} from "@/lib/proposal/service";
import { createAdminClient } from "@/lib/supabase/admin";
import { extractDocument, MAX_TEXT_CHARS, MAX_UPLOAD_BYTES } from "@/lib/documents/extract";
import { logEvent } from "@/lib/events";
import { notify, type NotifyKind } from "@/lib/notify";
import { DUPLICATE_WINDOW_DAYS, findDuplicates, priceMismatch, type OpenProposal } from "@/lib/proposal/intake-checks";
import { createClient } from "@/lib/supabase/server";

export type ActionState = { ok: boolean | null; message: string; at?: number };
export type IntakeState = { error: string | null; fieldErrors: FieldErrors; values: Record<string, string>; at?: number };

const uuid = z.uuid();

const toState = (r: Result<unknown>): ActionState => ({ ok: r.ok, message: r.message, at: Date.now() });

function done(r: Result<unknown>, proposalId: string): ActionState {
  revalidatePath("/proposals");
  revalidatePath(`/proposals/${proposalId}`);
  refresh();
  return toState(r);
}

/**
 * A24: the notification goes out after the answer has been sent to the browser, so it never slows
 * down or blocks the step itself. Any failure is logged on the proposal as notification_failed (E46).
 */
function notifyLater(kind: NotifyKind, proposalId: string, actor: { id: string; fullName: string }) {
  after(async () => {
    const db = createAdminClient();
    const { data: p, error } = await db.from("proposals").select("id, company_name, client_name, created_by").eq("id", proposalId).maybeSingle();
    let appBaseUrl: string | null = null;
    try {
      appBaseUrl = appEnv().APP_BASE_URL;
    } catch {
      appBaseUrl = null;
    }
    if (error || !p || !appBaseUrl) {
      await logEvent({
        type: "notification_failed",
        status: "error",
        message: `The ${kind.replace("_", " ")} notification was not sent: ${!appBaseUrl ? "APP_BASE_URL is not set on the server" : "the proposal could not be read"}. The step itself worked.`,
        proposalId,
        actorId: actor.id,
        detail: { kind, error: error?.message ?? null },
      }).catch(() => undefined);
      return;
    }
    await notify(db, kind, p, { actorId: actor.id, actorName: actor.fullName, appBaseUrl });
  });
}

async function signedIn() {
  const auth = await authorizeAction({ roles: PROPOSAL_ROLES });
  if (!auth.ok) return { error: { ok: false, message: auth.message, at: Date.now() } satisfies ActionState };
  return { user: auth.user };
}

// ------------------------------------------------------------------ intake + generate

export async function createAndGenerate(_prev: IntakeState, formData: FormData): Promise<IntakeState> {
  const auth = await authorizeAction({ roles: PROPOSAL_ROLES });
  if (!auth.ok) return { error: auth.message, fieldErrors: {}, values: {}, at: Date.now() };

  // A3 / rule 9: the form is checked before anything is saved or any Claude call is made (E2, E5, E6, E7).
  const parsed = parseIntakeForm(formData);
  if (!parsed.ok) {
    return { error: "Some fields need attention. Nothing was generated.", fieldErrors: parsed.errors, values: parsed.values, at: Date.now() };
  }

  // D46: an uploaded document travels as its extracted text and name (never the file itself).
  // Line breaks are put back to one character first (the browser sends two), so the text matches what was uploaded.
  const rawName = formData.get("document_name");
  const rawText = formData.get("document_text");
  const doc = z
    .object({ filename: z.string().trim().min(1).max(120), text: z.string().trim().min(1).max(MAX_TEXT_CHARS) })
    .safeParse({ filename: rawName, text: typeof rawText === "string" ? normaliseLineBreaks(rawText) : rawText });
  // An attached document that cannot be read is refused, never dropped without a word.
  if (rawName && !doc.success) {
    return {
      error: "The uploaded document could not be attached. Nothing was generated. Remove it and upload it again.",
      fieldErrors: {},
      values: { ...parsed.intake, supporting_text: parsed.supportingText },
      at: Date.now(),
    };
  }
  const db = createAdminClient();
  const created = await createProposal(db, auth.user, parsed.intake, parsed.supportingText, doc.success ? doc.data : null);
  if (!created.ok || !created.data) {
    return { error: created.message, fieldErrors: {}, values: { ...parsed.intake, supporting_text: parsed.supportingText }, at: Date.now() };
  }
  const id = created.data.id;
  // A18 / E38: the Review step warned about an open proposal for this client; going ahead is logged.
  const dupes = await openProposals(db).then((rows) => findDuplicates(rows.filter((r) => r.id !== id), { company: parsed.intake.company_name, email: parsed.intake.client_email }));
  if (dupes.length) {
    await logEvent({
      type: "duplicate_override",
      status: "info",
      message: `Created although ${dupes.length === 1 ? "an open proposal" : `${dupes.length} open proposals`} for this client already existed (${dupes.map((d) => d.company_name).join(", ")}).`,
      proposalId: id,
      actorId: auth.user.id,
      detail: { existing: dupes.map((d) => d.id) },
    }).catch(() => undefined);
  }
  // Price consistency: the notes name a price the pricing field does not. The proposal uses the pricing field.
  const mismatch = priceMismatch(parsed.intake.estimated_pricing ?? "", [parsed.supportingText, doc.success ? doc.data.text : ""].join("\n"));
  if (mismatch) {
    await logEvent({
      type: "price_mismatch",
      status: "info",
      message: `The notes mention ${mismatch.notes.join(", ")}, but the pricing field says ${mismatch.field.join(", ") || "no price"}. The proposal uses the pricing field.`,
      proposalId: id,
      actorId: auth.user.id,
      detail: mismatch,
    }).catch(() => undefined);
  }
  const generated = await generateDraft(db, auth.user, id, makeClaude);
  revalidatePath("/proposals");
  redirect(`/proposals/${id}?${new URLSearchParams({ notice: generated.ok ? "generated" : "generation_failed" })}`);
}

/** Open proposals from the last 14 days (A18). Empty when they cannot be read: the warning is a help, not a gate. */
async function openProposals(db: { from: ReturnType<typeof createAdminClient>["from"] }): Promise<(OpenProposal & { salesperson_name: string })[]> {
  const since = new Date(Date.now() - DUPLICATE_WINDOW_DAYS * 24 * 3600_000).toISOString();
  const { data, error } = await db.from("proposals").select("id, company_name, client_email, status, created_at, salesperson_name").neq("status", "sent").gte("created_at", since).limit(500);
  return error || !data ? [] : (data as (OpenProposal & { salesperson_name: string })[]);
}

/** Called by the intake's Review step: open proposals for the same client email or company (A18, E38). */
export async function checkDuplicateAction(input: { company: string; email: string }): Promise<{ ok: true; total: number; matches: { id: string; company: string; owner: string; createdAt: string; status: string }[] } | { ok: false }> {
  const auth = await authorizeAction({ roles: PROPOSAL_ROLES });
  if (!auth.ok) return { ok: false };
  const typed = z.object({ company: z.string().max(200), email: z.string().max(320) }).safeParse(input);
  if (!typed.success) return { ok: false };
  const rows = await openProposals(await createClient());
  const all = findDuplicates(rows, typed.data);
  // The real total, even though only the newest three are listed (final-run finding 1).
  return {
    ok: true,
    total: all.length,
    matches: all
      .slice(0, 3)
      .map((r) => ({ id: r.id, company: r.company_name, owner: (r as { salesperson_name?: string }).salesperson_name ?? "", createdAt: r.created_at, status: r.status })),
  };
}

export async function generateAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const s = await signedIn();
  if (s.error) return s.error;
  const id = uuid.safeParse(formData.get("proposalId"));
  if (!id.success) return { ok: false, message: "Unknown proposal." };
  return done(await generateDraft(createAdminClient(), s.user, id.data, makeClaude), id.data);
}

/** Recover draft (A19, E40): rebuilds the sections from Claude's kept answer. No Claude call. */
export async function recoverDraftAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const s = await signedIn();
  if (s.error) return s.error;
  const id = uuid.safeParse(formData.get("proposalId"));
  if (!id.success) return { ok: false, message: "Unknown proposal." };
  return done(await recoverDraft(createAdminClient(), s.user, id.data), id.data);
}

// ------------------------------------------------------------------ edit

export async function editSectionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const s = await signedIn();
  if (s.error) return s.error;
  const input = z
    .object({ proposalId: uuid, sectionId: uuid, version: z.coerce.number().int().min(0), content: z.string() })
    .safeParse({
      proposalId: formData.get("proposalId"),
      sectionId: formData.get("sectionId"),
      version: formData.get("version"),
      content: formData.get("content"),
    });
  if (!input.success) return { ok: false, message: "The edit could not be read. Reload the page and try again.", at: Date.now() };
  const { proposalId, sectionId, version, content } = input.data;
  return done(await editSection(createAdminClient(), s.user, proposalId, sectionId, content, version), proposalId);
}

// ------------------------------------------------------------------ gaps (D43) and history (A7)

export async function answerGapAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const s = await signedIn();
  if (s.error) return s.error;
  const input = z
    .object({
      proposalId: uuid,
      sectionId: uuid,
      version: z.coerce.number().int().min(0),
      marker: z.string().min(1).max(600),
      index: z.coerce.number().int().min(0),
      answer: z.string().max(5000),
    })
    .safeParse({
      proposalId: formData.get("proposalId"),
      sectionId: formData.get("sectionId"),
      version: formData.get("version"),
      marker: formData.get("marker"),
      index: formData.get("index"),
      answer: formData.get("answer") ?? "",
    });
  if (!input.success) return { ok: false, message: "The answer could not be read. Reload the page and try again.", at: Date.now() };
  const { proposalId, sectionId, version, marker, index, answer } = input.data;
  return done(await answerGap(createAdminClient(), s.user, proposalId, sectionId, version, { raw: marker, index }, answer), proposalId);
}

export async function restoreVersionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const s = await signedIn();
  if (s.error) return s.error;
  const input = z
    .object({ proposalId: uuid, sectionId: uuid, restore: z.coerce.number().int().min(1), version: z.coerce.number().int().min(0) })
    .safeParse({ proposalId: formData.get("proposalId"), sectionId: formData.get("sectionId"), restore: formData.get("restore"), version: formData.get("version") });
  if (!input.success) return { ok: false, message: "The request could not be read. Reload the page and try again.", at: Date.now() };
  const { proposalId, sectionId, restore, version } = input.data;
  return done(await restoreVersion(createAdminClient(), s.user, proposalId, sectionId, restore, version), proposalId);
}

// ------------------------------------------------------------------ revise one section (R5)

export async function regenerateAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const s = await signedIn();
  if (s.error) return s.error;
  const input = z
    .object({ proposalId: uuid, sectionId: uuid, instruction: z.string().max(5000) })
    .safeParse({ proposalId: formData.get("proposalId"), sectionId: formData.get("sectionId"), instruction: formData.get("instruction") ?? "" });
  if (!input.success) return { ok: false, message: "The request could not be read. Reload the page and try again.", at: Date.now() };
  const { proposalId, sectionId, instruction } = input.data;
  return done(await regenerateSection(createAdminClient(), s.user, proposalId, sectionId, instruction, makeClaude), proposalId);
}

// ------------------------------------------------------------------ fact check (A6)

export async function dismissFlagAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const s = await signedIn();
  if (s.error) return s.error;
  const input = z
    .object({ proposalId: uuid, sectionId: uuid, value: z.string().min(1).max(200), reason: z.string().max(2000) })
    .safeParse({
      proposalId: formData.get("proposalId"),
      sectionId: formData.get("sectionId"),
      value: formData.get("value"),
      reason: formData.get("reason") ?? "",
    });
  if (!input.success) return { ok: false, message: "The request could not be read. Reload the page and try again.", at: Date.now() };
  const { proposalId, sectionId, value, reason } = input.data;
  return done(await dismissFactFlag(createAdminClient(), s.user, proposalId, sectionId, value, reason), proposalId);
}

// ------------------------------------------------------------------ approval

export async function submitAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const s = await signedIn();
  if (s.error) return s.error;
  const id = uuid.safeParse(formData.get("proposalId"));
  if (!id.success) return { ok: false, message: "Unknown proposal." };
  const r = await submitForApproval(createAdminClient(), s.user, id.data);
  if (r.ok) notifyLater("submitted", id.data, s.user);
  return done(r, id.data);
}

export async function approveAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const s = await signedIn();
  if (s.error) return s.error;
  const id = uuid.safeParse(formData.get("proposalId"));
  if (!id.success) return { ok: false, message: "Unknown proposal." };
  const reviewed = String(formData.get("reviewedFingerprint") ?? "");
  const r = await approveProposal(createAdminClient(), s.user, id.data, /^[0-9a-f]{64}$/.test(reviewed) ? reviewed : null);
  if (r.ok) notifyLater("approved", id.data, s.user);
  return done(r, id.data);
}

export async function requestChangesAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const s = await signedIn();
  if (s.error) return s.error;
  const id = uuid.safeParse(formData.get("proposalId"));
  if (!id.success) return { ok: false, message: "Unknown proposal." };
  const comment = String(formData.get("comment") ?? "");
  const r = await requestChanges(createAdminClient(), s.user, id.data, comment);
  if (r.ok) notifyLater("changes_requested", id.data, s.user);
  return done(r, id.data);
}

// ------------------------------------------------------------------ send

export async function sendAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const s = await signedIn();
  if (s.error) return s.error;
  const id = uuid.safeParse(formData.get("proposalId"));
  if (!id.success) return { ok: false, message: "Unknown proposal." };
  let appBaseUrl: string;
  try {
    appBaseUrl = appEnv().APP_BASE_URL;
  } catch {
    return { ok: false, message: "Sending is not set up on the server (APP_BASE_URL is missing). Nothing was sent. Tell an admin.", at: Date.now() };
  }
  const confirmedNotSent = formData.get("confirmNotSent") === "yes";
  return done(await sendToClient(createAdminClient(), s.user, id.data, { appBaseUrl, confirmedNotSent }), id.data);
}

// ------------------------------------------------------------------ client link (A12, E33)

export async function clientLinkAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const s = await signedIn();
  if (s.error) return s.error;
  const input = z
    .object({ proposalId: uuid, op: z.enum(["revoke", "restore", "extend"]) })
    .safeParse({ proposalId: formData.get("proposalId"), op: formData.get("op") });
  if (!input.success) return { ok: false, message: "The request could not be read. Reload the page and try again.", at: Date.now() };
  return done(await manageClientLink(createAdminClient(), s.user, input.data.proposalId, input.data.op), input.data.proposalId);
}

// ------------------------------------------------------------------ upload and fill from document (R4, D46, E10)

export type DocumentState =
  | { ok: true; filename: string; text: string; truncated: boolean; pages: number | null }
  | { ok: false; message: string };

/** Reads the text out of an uploaded file. Nothing is stored yet: the text is saved with the proposal. */
export async function extractDocumentAction(formData: FormData): Promise<DocumentState> {
  const auth = await authorizeAction({ roles: PROPOSAL_ROLES });
  if (!auth.ok) return { ok: false, message: auth.message };
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, message: "Choose a file first." };
  const result =
    file.size > MAX_UPLOAD_BYTES
      ? await extractDocument({ name: file.name, size: file.size, bytes: new Uint8Array() })
      : await extractDocument({ name: file.name, size: file.size, bytes: new Uint8Array(await file.arrayBuffer()) });
  if (!result.ok) {
    await logEvent({ proposalId: null, actorId: auth.user.id, type: "document_rejected", status: "info", message: `${auth.user.fullName} uploaded a document that was refused: ${result.message}`, detail: { code: result.code, size: file.size } });
    return { ok: false, message: result.message };
  }
  await logEvent({
    proposalId: null,
    actorId: auth.user.id,
    type: "document_uploaded",
    status: "success",
    message: `${auth.user.fullName} uploaded ${result.filename} (${result.text.length.toLocaleString("en-GB")} characters${result.pages ? `, ${result.pages} pages` : ""}).`,
    detail: { kind: result.kind, pages: result.pages, truncated: result.truncated },
  });
  return { ok: true, filename: result.filename, text: result.text, truncated: result.truncated, pages: result.pages };
}

export type FillState = { ok: true; message: string; fields: Record<string, string> } | { ok: false; message: string };

export async function fillFromDocumentAction(input: { text: string; filename: string }): Promise<FillState> {
  const auth = await authorizeAction({ roles: PROPOSAL_ROLES });
  if (!auth.ok) return { ok: false, message: auth.message };
  const parsed = z.object({ text: z.string().max(MAX_TEXT_CHARS), filename: z.string().max(120) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: "The document could not be read. Upload it again." };
  const r = await fillIntakeFromDocument(createAdminClient(), auth.user, parsed.data.text, parsed.data.filename || "the document", makeClaude);
  return r.ok ? { ok: true, message: r.message, fields: r.data?.fields ?? {} } : { ok: false, message: r.message };
}

// ------------------------------------------------------------------ standard terms (D42)

export async function saveTermAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const auth = await authorizeAction({ admin: true });
  if (!auth.ok) return { ok: false, message: auth.message, at: Date.now() };
  const input = z
    .object({
      id: z.union([uuid, z.literal("")]),
      label: z.string().max(200),
      body: z.string().max(2000),
      position: z.coerce.number().int(),
      active: z.boolean(),
      expectedUpdatedAt: z.string().max(64).optional(),
    })
    .safeParse({
      id: formData.get("id") ?? "",
      label: formData.get("label") ?? "",
      body: formData.get("body") ?? "",
      position: formData.get("position"),
      active: formData.get("active") === "on",
      expectedUpdatedAt: (formData.get("expectedUpdatedAt") as string | null) || undefined,
    });
  if (!input.success) return { ok: false, message: "The term could not be read. Reload the page and try again.", at: Date.now() };
  const r = await saveStandardTerm(createAdminClient(), auth.user, { ...input.data, id: input.data.id || null });
  revalidatePath("/terms");
  revalidatePath("/proposals/new");
  refresh();
  return toState(r);
}
