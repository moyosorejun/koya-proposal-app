// The intake form in three steps (D48): Client, The project, Commercials.
// Each step is checked with the SAME rules the server uses (lib/intake.ts), so "Next"
// never lets through something the server will refuse, and the server still checks everything.
import { intakeSchema, supportingTextSchema, type FieldErrors, type IntakeField } from "./intake";

export const STEPS = [
  { key: "client", title: "Client", hint: "Who the proposal is for.", fields: ["client_name", "client_email", "company_name", "date_of_call", "salesperson_name"] },
  {
    key: "project",
    title: "The project",
    hint: "What the client told you on the call. Plain notes are fine.",
    fields: ["client_needs_summary", "project_scope", "goals_and_objectives", "recommended_services", "supporting_text"],
  },
  { key: "commercials", title: "Commercials", hint: "Only what was actually agreed or quoted.", fields: ["proposed_timeline", "estimated_pricing"] },
] as const satisfies readonly { key: string; title: string; hint: string; fields: readonly (IntakeField | "supporting_text")[] }[];

export type StepIndex = 0 | 1 | 2;
export type FormField = IntakeField | "supporting_text";

export function stepOf(field: FormField): StepIndex {
  const i = STEPS.findIndex((s) => (s.fields as readonly string[]).includes(field));
  return (i < 0 ? 0 : i) as StepIndex;
}

/** After the server refuses the form, open the first step that has a field to fix. */
export function firstStepWithError(errors: FieldErrors): StepIndex | null {
  const steps = (Object.keys(errors) as FormField[]).filter((k) => errors[k]).map(stepOf);
  return steps.length ? (Math.min(...steps) as StepIndex) : null;
}

/** Checks one step's fields with the server's own rules. An empty result means the step is fine. */
export function validateStep(values: Record<string, string>, step: StepIndex, now: Date = new Date()): FieldErrors {
  const fields = STEPS[step].fields as readonly FormField[];
  const errors: FieldErrors = {};
  const parsed = intakeSchema(now).safeParse(Object.fromEntries(INTAKE_KEYS.map((k) => [k, values[k] ?? ""])));
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]) as FormField;
      if (fields.includes(key)) errors[key as IntakeField] ??= issue.message;
    }
  }
  if (fields.includes("supporting_text")) {
    const s = supportingTextSchema.safeParse(values.supporting_text ?? "");
    if (!s.success) errors.supporting_text = s.error.issues[0]?.message;
  }
  return errors;
}

const INTAKE_KEYS: IntakeField[] = [
  "client_name",
  "client_email",
  "company_name",
  "date_of_call",
  "salesperson_name",
  "client_needs_summary",
  "project_scope",
  "goals_and_objectives",
  "recommended_services",
  "proposed_timeline",
  "estimated_pricing",
];

const OPTIONAL: IntakeField[] = ["client_needs_summary", "project_scope", "goals_and_objectives", "recommended_services", "proposed_timeline", "estimated_pricing"];
const VAGUE = /^(tbd|tbc|n\/?a|none|unknown|not sure|\?+|-+|\.+)$/i;

/** Optional fields that are empty or too vague, shown before paying for a generation (A4, light version). */
export function readiness(values: Record<string, string>) {
  return OPTIONAL.map((f) => {
    const v = (values[f] ?? "").trim();
    if (!v) return { field: f, problem: "missing" as const };
    if (VAGUE.test(v) || v.split(/\s+/).length < 2) return { field: f, problem: "looks thin" as const };
    // Claude never invents a price, so pricing with no number in it ends up as a [Needs input] gap anyway.
    if (f === "estimated_pricing" && !/\d/.test(v)) return { field: f, problem: "has no figure" as const };
    return { field: f, problem: null };
  }).filter((r) => r.problem);
}

/** How many of a step's fields have something in them, for the step indicator. */
export function filledCount(values: Record<string, string>, step: StepIndex): { filled: number; total: number } {
  const fields = STEPS[step].fields.filter((f) => f !== "supporting_text");
  return { filled: fields.filter((f) => (values[f] ?? "").trim()).length, total: fields.length };
}

/**
 * True when a saved draft holds something the person actually typed. The form saves itself as soon as it
 * opens, with the salesperson name already filled in, so that alone is not worth a "restored" message.
 */
export function hasTyping(saved: Record<string, string>, defaults: Record<string, string>): boolean {
  return Object.entries(saved).some(([k, v]) => v.trim() !== "" && v.trim() !== (defaults[k] ?? "").trim());
}

/** The draft kept in this browser tab (sessionStorage) so a reload does not lose the typing.
 *  One per signed-in user, so a draft never appears for the next person who signs in on the same tab. */
export const DRAFT_PREFIX = "koya:intake-draft:";
export function draftKey(userId: string): string {
  return `${DRAFT_PREFIX}v2:${userId}`;
}

/** Removes every intake draft in this tab, including the old shared v1 one: on sign out and after Generate succeeds. */
export function clearDrafts(storage: Pick<Storage, "length" | "key" | "removeItem">): void {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k?.startsWith(DRAFT_PREFIX)) keys.push(k);
  }
  keys.forEach((k) => storage.removeItem(k));
}

/** Reads a saved draft defensively: anything that is not a flat object of strings is ignored. */
export function parseDraft(raw: string | null): Record<string, string> | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    const out: Record<string, string> = {};
    for (const k of [...INTAKE_KEYS, "supporting_text"]) {
      const v = (data as Record<string, unknown>)[k];
      if (typeof v === "string") out[k] = v.slice(0, 25_000);
    }
    return Object.values(out).some((v) => v.trim()) ? out : null;
  } catch {
    return null;
  }
}
