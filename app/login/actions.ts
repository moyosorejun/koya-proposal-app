"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/safe-next";
import { MESSAGES } from "@/lib/auth";

export type SignInState = { error: string | null; email: string };

const signInSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

// One message for a wrong email OR a wrong password, so the screen never reveals
// which email addresses have an account.
const WRONG_DETAILS = "Email or password is incorrect.";

export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const parsed = signInSchema.safeParse({ email, password: formData.get("password") });

  if (!parsed.success) {
    return { error: "Enter your email address and password.", email };
  }

  const supabase = await createClient();
  let authFailed: "wrong_details" | "unavailable" | null = null;

  try {
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) authFailed = (error.status ?? 0) >= 500 ? "unavailable" : "wrong_details";
  } catch {
    authFailed = "unavailable";
  }

  if (authFailed === "unavailable") {
    return { error: "Sign-in is not available right now. Wait a minute and try again.", email };
  }
  if (authFailed === "wrong_details") {
    return { error: WRONG_DETAILS, email };
  }

  // Correct password, but is this account set up for this app? (For example, an old Week 2 user.)
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  const { data: profile, error: profileError } = userId
    ? await supabase.from("profiles").select("id").eq("id", userId).maybeSingle()
    : { data: null, error: null };

  if (profileError) {
    await supabase.auth.signOut();
    return { error: "Sign-in is not available right now. Wait a minute and try again.", email };
  }
  if (!profile) {
    await supabase.auth.signOut();
    return { error: MESSAGES.noProfile, email };
  }

  redirect(safeNextPath(formData.get("next")));
}
