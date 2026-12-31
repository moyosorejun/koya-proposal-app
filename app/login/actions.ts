"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-next";
import { MESSAGES } from "@/lib/auth";
import { logEvent } from "@/lib/events";
import { signInFailure, type SignInFailure } from "@/lib/sign-in-failure";

export type SignInState = { error: string | null; email: string };

const signInSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

// One message for a wrong email OR a wrong password, so the screen never reveals
// which email addresses have an account.
const WRONG_DETAILS = "Email or password is incorrect.";
const UNAVAILABLE = "Sign-in is not available right now. Wait a minute and try again.";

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

export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase().slice(0, 320);
  const parsed = signInSchema.safeParse({ email, password: formData.get("password") });

  if (!parsed.success) {
    // Not logged: this path never reaches Supabase, so logging it would let anyone fill the event table (audit M3).
    return { error: "Enter your email address and password.", email };
  }

  const supabase = await createClient();
  let authFailed: FailReason | null = null;
  let authCode: string | null = null;

  try {
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) {
      authCode = error.code ?? null;
      authFailed = signInFailure(error.status ?? 0, error.code);
    }
  } catch {
    authFailed = "auth_unavailable";
  }

  // Each refusal gets its own message: a rate limit is not a wrong password (31 Dec finding).
  if (authFailed) return failed(email, authFailed, FAIL_MESSAGES[authFailed], authCode);

  // Correct password, but is this account set up for this app? (For example, an old Week 2 user.)
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  const { data: profile, error: profileError } = userId
    ? await supabase.from("profiles").select("id").eq("id", userId).maybeSingle()
    : { data: null, error: null };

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
