"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-next";
import { MESSAGES } from "@/lib/auth";
import { logEvent } from "@/lib/events";

export type SignInState = { error: string | null; email: string };

const signInSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

// One message for a wrong email OR a wrong password, so the screen never reveals
// which email addresses have an account.
const WRONG_DETAILS = "Email or password is incorrect.";
const UNAVAILABLE = "Sign-in is not available right now. Wait a minute and try again.";

type FailReason = "invalid_credentials" | "auth_unavailable" | "no_profile";

/** D22: failed sign-ins are logged with the email typed and a reason code. Never the password. */
async function failed(email: string, reason: FailReason, shown: string): Promise<SignInState> {
  await logEvent({
    type: "sign_in_failed",
    status: "error",
    message: `Sign-in failed (${reason.replaceAll("_", " ")}).`,
    detail: { email, reason },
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
  let authFailed: "invalid_credentials" | "auth_unavailable" | null = null;

  try {
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) authFailed = (error.status ?? 0) >= 500 ? "auth_unavailable" : "invalid_credentials";
  } catch {
    authFailed = "auth_unavailable";
  }

  if (authFailed === "auth_unavailable") return failed(email, authFailed, UNAVAILABLE);
  if (authFailed === "invalid_credentials") return failed(email, authFailed, WRONG_DETAILS);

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
