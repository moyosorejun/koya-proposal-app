// Public settings that may reach the browser (CLAUDE.md hard rule 2).
// Each NEXT_PUBLIC_ variable is written out by its full name so Next can inline it into browser code.
import { readEnv, supabasePublicSchema } from "./env-core";

export function supabasePublicEnv() {
  return readEnv(supabasePublicSchema, {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}
