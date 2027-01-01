// People management (D62): the admin adds people and sets their role.
// Checked here, the same for the form and the server, before anything touches Supabase.
import { z } from "zod";

export const ROLES = ["salesperson", "approver", "admin"] as const;
export type PersonRole = (typeof ROLES)[number];

export const ROLE_HELP: Record<PersonRole, string> = {
  salesperson: "Creates proposals, fills gaps, submits and sends their own.",
  approver: "Approves or requests changes on other people's proposals. Can also create proposals, which another approver must approve.",
  admin: "Adds people, sets roles and runs the Health page. Does not write or approve proposals.",
};

export function isRole(v: unknown): v is PersonRole {
  return typeof v === "string" && (ROLES as readonly string[]).includes(v);
}

export const newPersonSchema = z.object({
  fullName: z.string().trim().min(1, "Enter the person's full name.").max(200, "The name is too long: keep it to 200 characters."),
  email: z
    .string()
    .trim()
    .min(1, "Enter their email address.")
    .max(320, "The email is too long.")
    .pipe(z.email("Enter a valid email address, like name@company.com."))
    .transform((v) => v.toLowerCase()),
  role: z.enum(ROLES, { message: "Choose a role." }),
  password: z
    .string()
    .min(10, "Use a temporary password of at least 10 characters.")
    .max(72, "The password is too long: keep it to 72 characters."),
});

export type NewPerson = z.infer<typeof newPersonSchema>;

/** Why a role change is refused, or null if it may go ahead. An admin never changes their own role, so there is always an admin. */
export function roleChangeBlocked(actorId: string, targetId: string, from: PersonRole | null, to: PersonRole): string | null {
  if (actorId === targetId) return "You cannot change your own role. Ask another admin, so the app is never left without one.";
  if (from === null) return "That person was not found. Refresh the page.";
  if (from === to) return `They are already ${to === "admin" ? "an admin" : `a ${to}`}.`;
  return null;
}
