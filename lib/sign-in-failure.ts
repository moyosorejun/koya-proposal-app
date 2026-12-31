/** Why Supabase refused a sign-in, from its status and error code (supabase-js AuthError). */
export type SignInFailure = "invalid_credentials" | "auth_unavailable" | "rate_limited" | "not_confirmed" | "blocked";

export function signInFailure(status: number, code: string | undefined): SignInFailure {
  if (status === 429 || code === "over_request_rate_limit") return "rate_limited";
  if (status >= 500) return "auth_unavailable";
  if (code === "email_not_confirmed") return "not_confirmed";
  if (code === "user_banned") return "blocked";
  // Wrong email and wrong password share one message, so the screen never reveals who has an account.
  return "invalid_credentials";
}
