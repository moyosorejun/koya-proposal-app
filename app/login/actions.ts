"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-next";
import { MESSAGES } from "@/lib/auth";
import { logEvent } from "@/lib/events";
import { AUTH_UNAVAILABLE, isAuthOutage, signInFailure, type SignInFailure } from "@/lib/sign-in-failure";
import { createAdminClient } from "@/lib/supabase/admin";
import { takeFlag } from "@/lib/test-mode";

export type SignInState = { error: string | null; email: string };

const signInSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

// One message for a wrong email OR a wrong password, so the screen never reveals
// which email addresses have an account.
const WRONG_DETAILS = "Email or password is incorrect.";
const UNAVAILABLE = AUTH_UNAVAILABLE;

type FailReason = SignInFailure | "no_profile";

const FAIL_MESSAGES: Record<SignInFailure, string> = {
  invalid_credentials: WRONG_DETAILS,
  auth_unavailable: UNAVAILABLE,
  rate_limited: "Too many sign-in attempts in a short time. Wait 5 minutes, then try again.",
  not_confirmed: "This account has not been confirmed yet. Ask an admin to confirm it in Supabase.",
  blocked: "This account is blocked. Ask an admin.",
};

/** D22: failed sign-ins are logged with the email typed, a reason and Supabase's own code. Never the password. */
async function failed(email: string, reason: FailReason, shown: string, code: string | null = null): Promise<SignInState> {
  await logEvent({
    type: "sign_in_failed",
    status: "error",
    message: `Sign-in failed (${reason.replaceAll("_", " ")}).`,
    detail: { email, reason, code },
  });
  return { error: shown, email };
}

/** True when an armed "auth" TEST MODE switch belongs to the admin with this email (and uses it). */
async function authTestModeFor(email: string): Promise<boolean> {
  try {
    const db = createAdminClient();
    const { data } = await db
      .from("test_mode_flags")
      .select("armed_by")
      .eq("failure_kind", "auth")
      .is("consumed_at", null)
      .is("cancelled_at", null)
      .gt("expires_at", new Date().toISOString())
      .limit(1)
      .maybeSingle();
    if (!data?.armed_by) return false;
    const { data: admin } = await db.auth.admin.getUserById(String(data.armed_by));
    if (admin?.user?.email?.toLowerCase() !== email) return false;
    return await takeFlag(db, "auth", { proposalId: null, actorId: String(data.armed_by) });
  } catch {
    return false; // TEST MODE never blocks a real sign-in by accident.
  }
}

export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 320);
  const parsed = signInSchema.safeParse({ email, password: formData.get("password") });

  if (!parsed.success) {
    // Not logged: this path never reaches Supabase, so logging it would let anyone fill the event table (audit M3).
    return { error: "Enter your email address and password.", email };
  }

  // TEST MODE "auth": only the admin who armed it is affected, on their own next sign-in.
  if (await authTestModeFor(email)) return failed(email, "auth_unavailable", UNAVAILABLE, "test_mode");

  const supabase = await createClient();
  let authFailed: FailReason | null = null;
  let authCode: string | null = null;

  try {
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) {
      authCode = error.code ?? null;
      authFailed = signInFailure(error.status ?? 0, error.code);
    }
  } catch (err) {
    authFailed = "auth_unavailable";
    authCode = isAuthOutage(err) ? "no_answer" : "unexpected";
  }

  // Each refusal gets its own message: a rate limit is not a wrong password (31 Dec finding).
  if (authFailed) return failed(email, authFailed, FAIL_MESSAGES[authFailed], authCode);

  // Correct password, but is this account set up for this app? (For example, an old Week 2 user.)
  // A failure here is the sign-in service, not a missing account: before Phase 4a it said "not set up".
  const { data: claims, error: claimsError } = await supabase.auth.getClaims().catch((error: unknown) => ({ data: null, error }));
  const userId = claims?.claims?.sub;
  if (claimsError || !userId) {
    await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
    return failed(email, "auth_unavailable", UNAVAILABLE, "claims_unreadable");
  }
  const { data: profile, error: profileError } = await supabase.from("profiles").select("id").eq("id", userId).maybeSingle();

  if (profileError) {
    await supabase.auth.signOut({ scope: "local" });
    return failed(email, "auth_unavailable", UNAVAILABLE);
  }
  if (!profile) {
    await supabase.auth.signOut({ scope: "local" });
    return failed(email, "no_profile", MESSAGES.noProfile);
  }

  // If this log fails, sign-in still goes ahead: logEvent already reported it on the server.
  await logEvent({
    type: "signed_in",
    status: "success",
    message: "Signed in.",
    actorId: profile.id,
    detail: { email },
  });

  redirect(safeNextPath(formData.get("next")));
}
