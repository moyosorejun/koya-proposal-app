// Supabase client for server code that acts AS the signed-in user.
// It reads the user's session from cookies, so the database applies that user's
// grants and RLS policies (read-only for signed-in users, decision D17).
import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { supabasePublicEnv } from "@/lib/env.public";

export async function createClient() {
  const cookieStore = await cookies();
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
