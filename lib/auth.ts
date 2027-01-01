// Who is signed in, and what may they do? (A1, CLAUDE.md hard rule 3)
// Every page and every server action calls one of these before doing anything.
import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AUTH_UNAVAILABLE, isAuthOutage } from "@/lib/sign-in-failure";

export type Role = "salesperson" | "approver" | "admin";

/** The roles that work on proposals. An admin manages people and the Health page, not proposals (D62). */
export const PROPOSAL_ROLES: Role[] = ["salesperson", "approver"];

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isAdmin: boolean;
};

export type AuthState =
  | { status: "signed_out" }
  /** Supabase Auth did not answer: we cannot tell who this is, but they are not signed out (Phase 4a). */
  | { status: "auth_unavailable" }
  | { status: "no_profile"; id: string; email: string }
  | { status: "ok"; user: CurrentUser };

export const MESSAGES = {
  signedOut: "Your session has ended. Please sign in again.",
  noProfile: "Your account is not set up for this app. Ask an admin.",
  forbidden: "You do not have permission to do this.",
  authUnavailable: AUTH_UNAVAILABLE,
} as const;

export const ROLE_LABELS: Record<Role, string> = {
  salesperson: "Salesperson",
  approver: "Approver",
  admin: "Admin",
};

/**
 * Reads the session once per request (React cache).
 * getClaims() verifies the token. The profile is read as the user, so RLS applies.
 * Throws if the database cannot be reached, so the page shows an error instead of
 * wrongly treating the user as signed out.
 */
export const getAuthState = cache(async (): Promise<AuthState> => {
  const supabase = await createClient();
  let data: Awaited<ReturnType<typeof supabase.auth.getClaims>>["data"];
  let error: unknown;
  try {
    ({ data, error } = await supabase.auth.getClaims());
  } catch (err) {
    return isAuthOutage(err) || err instanceof TypeError ? { status: "auth_unavailable" } : { status: "signed_out" };
  }
  if (error && isAuthOutage(error)) return { status: "auth_unavailable" };
  const claims = data?.claims;
  if (error || !claims?.sub) return { status: "signed_out" };

  const id = claims.sub;
  const email = typeof claims.email === "string" ? claims.email : "";

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, role, is_admin")
    .eq("id", id)
    .maybeSingle();

  if (profileError) {
    throw new Error("Could not load your profile. Refresh the page to try again.");
  }
  if (!profile) return { status: "no_profile", id, email };

  return {
    status: "ok",
    user: {
      id,
      email,
      fullName: profile.full_name,
      role: profile.role as Role,
      isAdmin: profile.is_admin === true,
    },
  };
});

/** For pages: returns the user, or sends them to sign in / the no-access page. */
export async function requireUser(): Promise<CurrentUser> {
  const state = await getAuthState();
  if (state.status === "signed_out") redirect("/login");
  if (state.status === "auth_unavailable") redirect("/login?reason=auth_unavailable");
  if (state.status === "no_profile") redirect("/no-access?reason=setup");
  return state.user;
}

/** For pages: the user must have one of these roles. */
export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/no-access");
  return user;
}

/** For proposal pages: salespeople and approvers. An admin runs the site, not the deals (D62), so they go to the Overview. */
export async function requireTeamMember(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role === "admin") redirect("/admin");
  return user;
}

/** For pages: admin only (health page, TEST MODE). */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  // Someone without admin rights (for example after Back from another account) goes to their own home, not an error page.
  if (!user.isAdmin) redirect("/proposals");
  return user;
}

export type ActionAuth =
  | { ok: true; user: CurrentUser }
  | { ok: false; code: 401 | 403 | 503; message: string };

/**
 * For server actions and route handlers: never redirects, returns a clear result instead,
 * so the caller can answer 401/403 and show the message (E26).
 */
export async function authorizeAction(options: { roles?: Role[]; admin?: boolean } = {}): Promise<ActionAuth> {
  const state = await getAuthState();
  if (state.status === "signed_out") return { ok: false, code: 401, message: MESSAGES.signedOut };
  if (state.status === "auth_unavailable") return { ok: false, code: 503, message: MESSAGES.authUnavailable };
  if (state.status === "no_profile") return { ok: false, code: 403, message: MESSAGES.noProfile };

  const { user } = state;
  if (options.roles && !options.roles.includes(user.role)) return { ok: false, code: 403, message: MESSAGES.forbidden };
  if (options.admin && !user.isAdmin) return { ok: false, code: 403, message: MESSAGES.forbidden };
  return { ok: true, user };
}
