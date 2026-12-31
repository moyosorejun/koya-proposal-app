// The intake form (R1): the 11 fields from docs/brief/assets/intake-form-fields.md,
// checked the same way in the browser and on the server (A3). Checked BEFORE any
// Claude call, so a bad form never costs tokens (CLAUDE.md rule 9).
import { z } from "zod";

export const INTAKE_FIELDS = [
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
] as const;
export type IntakeField = (typeof INTAKE_FIELDS)[number];

/** Character limits (E7). The form shows a count near the limit; the server refuses anything over. */
export const LIMITS: Record<IntakeField, number> & { supporting_text: number } = {
  client_name: 200,
  client_email: 320,
  company_name: 200,
  date_of_call: 10,
  salesperson_name: 200,
  client_needs_summary: 4000,
  project_scope: 4000,
  goals_and_objectives: 3000,
  recommended_services: 3000,
  proposed_timeline: 1500,
  estimated_pricing: 2000,
  // Supporting material is reference data with a hard cap (A13, 03 "Injection guard").
  supporting_text: 20000,
};

export const FIELD_LABELS: Record<IntakeField, string> = {
  client_name: "Client name",
  client_email: "Client email",
  company_name: "Company name",
  date_of_call: "Date of call",
  salesperson_name: "Salesperson name",
  client_needs_summary: "Summary of the client's needs",
  project_scope: "Project scope",
  goals_and_objectives: "Goals and objectives",
  recommended_services: "Recommended services or deliverables",
  proposed_timeline: "Proposed timeline",
  estimated_pricing: "Estimated pricing",
};

/** What each field is for, shown under it (Koya Studio intake, D48). */
export const FIELD_HINTS: Record<IntakeField, string> = {
  client_name: "The person the proposal is addressed to.",
  client_email: "Where the proposal link and PDF go. Check the spelling.",
  company_name: "As the client writes it.",
  date_of_call: "The day of the discovery call.",
  salesperson_name: "You, unless you are drafting for a colleague.",
  client_needs_summary: "What the client said they need, in their words where you can.",
  project_scope: "Roles, numbers, locations and anything ruled out.",
  goals_and_objectives: "What success looks like for them, and by when.",
  recommended_services: "What Koya will do: search, screening, assessments, onboarding.",
  proposed_timeline: "Only dates that were discussed. Leave blank if none were.",
  estimated_pricing: "Only what was quoted or agreed. Claude never invents a price.",
};

/** A realistic example in each empty field (placeholder text), so people see the level of detail that helps. */
export const FIELD_EXAMPLES: Record<IntakeField, string> = {
  client_name: "Priya Shah",
  client_email: "priya.shah@northwind.co.uk",
  company_name: "Northwind Logistics",
  date_of_call: "",
  salesperson_name: "Jordan Ellis",
  client_needs_summary: "Two new warehouses open in March. They need site managers and shift leads, and their last agency sent weak shortlists.",
  project_scope: "2 site managers and 6 shift leads, Leeds and Bristol. Permanent roles. No temp staff.",
  goals_and_objectives: "All 8 roles filled by 31 March, with at least 3 strong candidates per role.",
  recommended_services: "Retained search for the site managers, volume screening for the shift leads, reference checks.",
  proposed_timeline: "Kick-off week of 18 January; shortlists by early February; offers by mid-March.",
  estimated_pricing: "15% of first-year base salary per hire, payable on start. 12-week free replacement.",
};

/** D3: these five must be filled in. The other six go through the gap check (A4, Phase 3). */
export const REQUIRED_FIELDS: IntakeField[] = ["client_name", "client_email", "company_name", "date_of_call", "salesperson_name"];

const EARLIEST_CALL = "2000-01-01";

/** Today's date as YYYY-MM-DD, plus one day of slack so a call "today" works in every time zone (D37). */
export function latestAllowedCallDate(now: Date = new Date()): string {
  const d = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

function text(field: IntakeField, required: boolean) {
  const label = FIELD_LABELS[field];
  const max = LIMITS[field];
  const base = z.string().trim().max(max, `${label} is too long: keep it to ${max} characters.`);
  return required ? base.min(1, `Enter the ${label.toLowerCase()}.`) : base;
}

export function intakeSchema(now: Date = new Date()) {
  const latest = latestAllowedCallDate(now);
  return z.object({
    client_name: text("client_name", true),
    client_email: z
      .string()
      .trim()
      .min(1, "Enter the client email.")
      .max(LIMITS.client_email, "Client email is too long.")
      .pipe(z.email("Enter a valid email address, like name@company.com."))
      .transform((v) => v.toLowerCase()),
    company_name: text("company_name", true),
    date_of_call: z
      .string()
      .trim()
      .min(1, "Enter the date of the call.")
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date as a full date, like 2026-12-28.")
      .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), "That date does not exist.")
      .refine((v) => v >= EARLIEST_CALL, "The date of the call looks wrong: it is before the year 2000.")
      .refine((v) => v <= latest, "The date of the call is in the future. Enter the day the call happened."),
    salesperson_name: text("salesperson_name", true),
    client_needs_summary: text("client_needs_summary", false),
    project_scope: text("project_scope", false),
    goals_and_objectives: text("goals_and_objectives", false),
    recommended_services: text("recommended_services", false),
    proposed_timeline: text("proposed_timeline", false),
    estimated_pricing: text("estimated_pricing", false),
  });
}

export type Intake = z.infer<ReturnType<typeof intakeSchema>>;

export const supportingTextSchema = z
  .string()
  .trim()
  .max(LIMITS.supporting_text, `Supporting material is too long: keep it to ${LIMITS.supporting_text.toLocaleString("en-GB")} characters.`);

export type FieldErrors = Partial<Record<IntakeField | "supporting_text", string>>;

export type IntakeResult =
  | { ok: true; intake: Intake; supportingText: string }
  | { ok: false; errors: FieldErrors; values: Record<string, string> };

/** Browsers send every line break in a form as two characters (\r\n). The character counter in the
 *  browser counts one, so without this a box that fits on screen could be refused as too long. */
export function normaliseLineBreaks(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

/** Reads and checks the form. Returns field-level messages (E2, E5, E6, E7) and the values to refill the form. */
export function parseIntakeForm(form: FormData | Record<string, unknown>, now: Date = new Date()): IntakeResult {
  const get = (k: string) => {
    const v = form instanceof FormData ? form.get(k) : form[k];
    return typeof v === "string" ? normaliseLineBreaks(v) : "";
  };
  const values: Record<string, string> = {};
  for (const f of INTAKE_FIELDS) values[f] = get(f);
  values.supporting_text = get("supporting_text");

  const errors: FieldErrors = {};
  const parsed = intakeSchema(now).safeParse(values);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]) as IntakeField;
      errors[key] ??= issue.message;
    }
  }
  const supporting = supportingTextSchema.safeParse(values.supporting_text);
  if (!supporting.success) errors.supporting_text = supporting.error.issues[0]?.message;

  if (!parsed.success || !supporting.success) return { ok: false, errors, values };
  return { ok: true, intake: parsed.data, supportingText: supporting.data };
}
