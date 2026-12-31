"use server";

// Server actions for proposals. Each one checks the signed-in user FIRST (CLAUDE.md rule 3,
// E26), then hands over to lib/proposal/service.ts, which re-checks the role and status.
import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { authorizeAction } from "@/lib/auth";
import { makeClaude } from "@/lib/ai/client";
import { appEnv } from "@/lib/env";
import { parseIntakeForm, type FieldErrors } from "@/lib/intake";
import {
  answerGap,
  approveProposal,
  createProposal,
  dismissFactFlag,
  editSection,
  manageClientLink,
  generateDraft,
  regenerateSection,
  requestChanges,
  restoreVersion,
  sendToClient,
  submitForApproval,
  type Result,
} from "@/lib/proposal/service";
import { createAdminClient } from "@/lib/supabase/admin";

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

async function signedIn() {
  const auth = await authorizeAction();
  if (!auth.ok) return { error: { ok: false, message: auth.message, at: Date.now() } satisfies ActionState };
  return { user: auth.user };
}

// ------------------------------------------------------------------ intake + generate

export async function createAndGenerate(_prev: IntakeState, formData: FormData): Promise<IntakeState> {
  const auth = await authorizeAction();
  if (!auth.ok) return { error: auth.message, fieldErrors: {}, values: {}, at: Date.now() };

  // A3 / rule 9: the form is checked before anything is saved or any Claude call is made (E2, E5, E6, E7).
  const parsed = parseIntakeForm(formData);
  if (!parsed.ok) {
    return { error: "Some fields need attention. Nothing was generated.", fieldErrors: parsed.errors, values: parsed.values, at: Date.now() };
  }

  const db = createAdminClient();
  const created = await createProposal(db, auth.user, parsed.intake, parsed.supportingText);
  if (!created.ok || !created.data) {
    return { error: created.message, fieldErrors: {}, values: { ...parsed.intake, supporting_text: parsed.supportingText }, at: Date.now() };
  }
  const id = created.data.id;
  const generated = await generateDraft(db, auth.user, id, makeClaude);
  revalidatePath("/proposals");
  redirect(`/proposals/${id}?${new URLSearchParams({ notice: generated.ok ? "generated" : "generation_failed" })}`);
}

export async function generateAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const s = await signedIn();
  if (s.error) return s.error;
  const id = uuid.safeParse(formData.get("proposalId"));
  if (!id.success) return { ok: false, message: "Unknown proposal." };
  return done(await generateDraft(createAdminClient(), s.user, id.data, makeClaude), id.data);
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
  return done(await submitForApproval(createAdminClient(), s.user, id.data), id.data);
}

export async function approveAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const s = await signedIn();
  if (s.error) return s.error;
  const id = uuid.safeParse(formData.get("proposalId"));
  if (!id.success) return { ok: false, message: "Unknown proposal." };
  const reviewed = String(formData.get("reviewedFingerprint") ?? "");
  return done(await approveProposal(createAdminClient(), s.user, id.data, /^[0-9a-f]{64}$/.test(reviewed) ? reviewed : null), id.data);
}

export async function requestChangesAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const s = await signedIn();
  if (s.error) return s.error;
  const id = uuid.safeParse(formData.get("proposalId"));
  if (!id.success) return { ok: false, message: "Unknown proposal." };
  const comment = String(formData.get("comment") ?? "");
  return done(await requestChanges(createAdminClient(), s.user, id.data, comment), id.data);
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
