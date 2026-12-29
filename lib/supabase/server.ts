// Supabase client for server code that acts AS the signed-in user.
// It reads the user's session from cookies, so the database applies that user's
// grants and RLS policies (read-only for signed-in users, decision D17).
import "server-only";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { createServerClient } from "@supabase/ssr";
import { supabasePublicEnv } from "@/lib/env.public";

export async function createClient() {
  const cookieStore = await cookies();
  // Supabase reads the clock (Date.now) to check if the session has expired. With
  // Partial Prefetching, Next may run this code while preparing a page in advance,
  // where reading the clock is not allowed. io() makes the rest run only for a real
  // visit. On a real request it resolves immediately.
  await io();
  const env = supabasePublicEnv();

  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Pages cannot set cookies. That is fine: proxy.ts refreshes the session on every request.
        }
      },
    },
  });
}
