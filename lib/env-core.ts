// Shared env-checking logic. No secrets are read here: callers pass the values in.
// Rule (CLAUDE.md hard rule 1): error messages name the variable, never show its value.
import { z } from "zod";

export type EnvSource = Record<string, string | undefined>;

export class EnvError extends Error {
  readonly missing: string[];
  readonly invalid: string[];

  constructor(missing: string[], invalid: string[]) {
    const parts: string[] = [];
    if (missing.length) parts.push(`missing: ${missing.join(", ")}`);
    if (invalid.length) parts.push(`invalid: ${invalid.join(", ")}`);
    super(`Environment variables not set up correctly (${parts.join("; ")}). Check .env.local or the Vercel settings.`);
    this.name = "EnvError";
    this.missing = missing;
    this.invalid = invalid;
  }
}

/** Empty strings count as missing (an unfilled line in .env.local is "NAME="). */
function normalise(source: EnvSource, keys: string[]): EnvSource {
  const out: EnvSource = {};
  for (const key of keys) {
    const value = source[key];
    out[key] = value === undefined || value.trim() === "" ? undefined : value.trim();
  }
  return out;
}

/** Splits zod issues into "missing" and "invalid" variable names. Never touches the values. */
export function checkEnv(schema: z.ZodObject, source: EnvSource): { missing: string[]; invalid: string[] } {
  const keys = Object.keys(schema.shape);
  const values = normalise(source, keys);
  const result = schema.safeParse(values);
  if (result.success) return { missing: [], invalid: [] };

  const missing = new Set<string>();
  const invalid = new Set<string>();
  for (const issue of result.error.issues) {
    const name = String(issue.path[0] ?? "unknown");
    if (values[name] === undefined) missing.add(name);
    else invalid.add(name);
  }
  return { missing: [...missing].sort(), invalid: [...invalid].sort() };
}

/** Returns the checked values, or throws EnvError listing names only. */
export function readEnv<S extends z.ZodObject>(schema: S, source: EnvSource): z.infer<S> {
  const keys = Object.keys(schema.shape);
  const values = normalise(source, keys);
  const result = schema.safeParse(values);
  if (result.success) return result.data;
  const { missing, invalid } = checkEnv(schema, source);
  throw new EnvError(missing, invalid);
}

// ---------- Schemas ----------

const required = z.string();
const url = z.url();

/** Safe for the browser. A secret key in the publishable slot is refused, so it can never be shipped. */
export const supabasePublicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: url,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: required.refine((v) => !v.startsWith("sb_secret_")),
});

/** Server only. A publishable key in the secret slot is refused (it would fail every write). */
export const supabaseServerSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: url,
  SUPABASE_SECRET_KEY: required.refine((v) => !v.startsWith("sb_publishable_")),
});

export const aiSchema = z.object({
  ANTHROPIC_API_KEY: required,
  ANTHROPIC_MODEL: z.string().optional(), // set in Phase 2
});

export const mailSchema = z.object({
  GMAIL_USER: z.email(),
  GMAIL_APP_PASSWORD: required,
  // Phase 4a (D56): while set, every client email goes to this inbox instead of the typed address.
  CLIENT_EMAIL_OVERRIDE: z.email().optional(),
});

export const appSchema = z.object({
  APP_BASE_URL: url,
});

export const cronSchema = z.object({
  CRON_SECRET: z.string().min(16).optional(), // required from Phase 4 (D23)
});

export const allSchemas = [supabasePublicSchema, supabaseServerSchema, aiSchema, mailSchema, appSchema, cronSchema];

/** Every problem across all groups, by name only. Used at server start and on the health page. */
export function checkAllEnv(source: EnvSource): { missing: string[]; invalid: string[] } {
  const missing = new Set<string>();
  const invalid = new Set<string>();
  for (const schema of allSchemas) {
    const r = checkEnv(schema, source);
    r.missing.forEach((n) => missing.add(n));
    r.invalid.forEach((n) => invalid.add(n));
  }
  return { missing: [...missing].sort(), invalid: [...invalid].sort() };
}
