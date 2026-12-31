/**
 * Is this Supabase Auth error an outage (no answer, a timeout, a 5xx) rather than a real "no"?
 * supabase-js names network failures AuthRetryableFetchError, with status 0 or the 5xx it got.
 * Used by the proxy, the session check and sign-in, so an outage is never shown as "signed out".
 */
export function isAuthOutage(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { name?: string; status?: number };
  if (e.name === "AuthRetryableFetchError") return true;
  return typeof e.status === "number" && (e.status === 0 || e.status >= 500);
}

export const AUTH_UNAVAILABLE = "The sign-in service cannot be reached. Your work is safe; try again in a minute.";

/** Why Supabase refused a sign-in, from its status and error code (supabase-js AuthError). */
export type SignInFailure = "invalid_credentials" | "auth_unavailable" | "rate_limited" | "not_confirmed" | "blocked";

export function signInFailure(status: number, code: string | undefined): SignInFailure {
  if (status === 429 || code === "over_request_rate_limit") return "rate_limited";
  // Status 0: no answer at all (network or timeout). Before Phase 4a this showed "incorrect password".
  if (status === 0 || status >= 500) return "auth_unavailable";
  if (code === "email_not_confirmed") return "not_confirmed";
  if (code === "user_banned") return "blocked";
  // Wrong email and wrong password share one message, so the screen never reveals who has an account.
  return "invalid_credentials";
}
