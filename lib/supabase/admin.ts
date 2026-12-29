// Supabase client with the SECRET key. Server only (CLAUDE.md hard rule 2).
//
// Why it never carries a user session (decision D21):
// Supabase decides who is asking from the token attached to each request. With no
// user token, the secret key acts as `service_role`, which skips RLS and uses the
// write grants from the migration. If a user's token were ever attached (from
// cookies or a stored session), the database would treat the request as that user
// and every write would be refused. So: no cookies, no stored session, no refresh.
//
// Only use this AFTER lib/auth.ts has checked the user and their role.
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseServerEnv } from "@/lib/env";

export function createAdminClient() {
  const env = supabaseServerEnv();
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
