// D9 / D16 / D36: names and the call date come from the intake, never from the model.
// The model writes {{client_name}} etc.; code fills them in.

export type NameFacts = {
  client_name: string;
  company_name: string;
  salesperson_name: string;
  date_of_call: string; // YYYY-MM-DD
};

export const PLACEHOLDER_KEYS = ["client_name", "company_name", "salesperson_name", "date_of_call"] as const;

/** "2026-12-28" becomes "28 December 2026". Invalid input is returned unchanged. */
export function formatCallDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** Replaces the four known placeholders. Unknown {{...}} are left visible so a human notices them. */
export function fillPlaceholders(text: string, facts: NameFacts): string {
  const values: Record<string, string> = {
    client_name: facts.client_name,
    company_name: facts.company_name,
    salesperson_name: facts.salesperson_name,
    date_of_call: formatCallDate(facts.date_of_call),
  };
  return text.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (whole, key: string) => values[key] ?? whole);
}
