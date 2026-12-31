// Runs before every page request (from the root proxy.ts).
// 1. Refreshes the Supabase session cookie so users stay signed in.
// 2. Sends signed-out visitors to /login.
// This is only a quick first check. Every page and server action checks the user
// again through lib/auth.ts, because a proxy alone is not a full auth solution.
import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { supabasePublicEnv } from "@/lib/env.public";

/** Paths anyone may open without signing in. /p/ is the client proposal view (token link).
 *  /auth/sign-out must work even when the session has already ended.
 *  /api/cron/watchdog is called by Vercel, not a person: it checks its own secret (exact path only). */
export function isPublicPath(pathname: string): boolean {
  return pathname === "/login" || pathname === "/auth/sign-out" || pathname === "/api/cron/watchdog" || pathname.startsWith("/p/");
}

export async function updateSession(request: NextRequest) {
  const env = supabasePublicEnv();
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
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const { pathname, search } = request.nextUrl;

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
