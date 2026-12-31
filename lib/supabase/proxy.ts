// Runs before every page request (from the root proxy.ts).
// 1. Refreshes the Supabase session cookie so users stay signed in.
// 2. Sends signed-out visitors to /login.
// This is only a quick first check. Every page and server action checks the user
// again through lib/auth.ts, because a proxy alone is not a full auth solution.
import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { supabasePublicEnv } from "@/lib/env.public";
import { isAuthOutage } from "@/lib/sign-in-failure";

/** Paths anyone may open without signing in. /p/ is the client proposal view (token link).
 *  /auth/sign-out must work even when the session has already ended.
 *  /api/cron/watchdog is called by Vercel, not a person: it checks its own secret (exact path only). */
export function isPublicPath(pathname: string): boolean {
  return pathname === "/login" || pathname === "/auth/sign-out" || pathname === "/api/cron/watchdog" || pathname.startsWith("/p/");
}

/** Shown when the server is missing its Supabase settings: a plain page, never a crash (Phase 4a, row 12). */
function notConfigured() {
  return new NextResponse("Koya Proposals is not available right now: the server is missing a setting. An admin can check the Vercel settings.", {
    status: 503,
    headers: { "content-type": "text/plain; charset=utf-8", "retry-after": "60" },
  });
}

export async function updateSession(request: NextRequest) {
  let env: ReturnType<typeof supabasePublicEnv>;
  try {
    env = supabasePublicEnv();
  } catch {
    console.error("[proxy] Supabase settings are missing (names on the Health page).");
    return notConfigured();
  }
  let response = NextResponse.next({ request });

  const supabase = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // getClaims() checks the token's signature. Never trust getSession() on the server.
  let signedIn = false;
  let authDown = false;
  try {
    const { data, error } = await supabase.auth.getClaims();
    signedIn = Boolean(data?.claims?.sub);
    authDown = Boolean(error) && isAuthOutage(error);
  } catch (err) {
    authDown = isAuthOutage(err) || err instanceof TypeError;
  }
  const { pathname, search } = request.nextUrl;

  // The sign-in service did not answer: we cannot tell whether this person is signed in. A page visit
  // goes to sign-in with a notice saying so (never "your session has ended"). Anything else (a server
  // action, a route) carries on, and the auth check there answers with its own "cannot be reached".
  if (authDown && !isPublicPath(pathname)) {
    console.error("[proxy] Supabase Auth did not answer.");
    if (request.method !== "GET") return response;
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("reason", "auth_unavailable");
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  if (!signedIn && !isPublicPath(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    if (pathname !== "/") url.searchParams.set("next", pathname + search);
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  return response;
}
