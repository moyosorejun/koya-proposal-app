// Server-only settings, including secrets (CLAUDE.md hard rules 1 and 2).
// Importing this file from browser code fails the build, thanks to "server-only".
// Values are checked when first used, so `next build` does not need every secret.
import "server-only";
import {
  aiSchema,
  appSchema,
  checkAllEnv as checkAll,
  cronSchema,
  mailSchema,
  readEnv,
  supabaseServerSchema,
} from "./env-core";

export const supabaseServerEnv = () => readEnv(supabaseServerSchema, process.env);
export const aiEnv = () => readEnv(aiSchema, process.env);
export const mailEnv = () => readEnv(mailSchema, process.env);
export const appEnv = () => readEnv(appSchema, process.env);
export const cronEnv = () => readEnv(cronSchema, process.env);

/** Names of missing or invalid variables. Never values. */
export const checkAllEnv = () => checkAll(process.env);
