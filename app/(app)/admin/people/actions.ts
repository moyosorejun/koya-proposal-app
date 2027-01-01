"use server";

// People page actions (D62). Each one checks the signed-in user is an admin first (CLAUDE.md rule 3),
// writes with the secret-key client, and logs the step (rule 6). Passwords are never logged.
import { refresh, revalidatePath } from "next/cache";
import { authorizeAction } from "@/lib/auth";
import { logEvent } from "@/lib/events";
import { isRole, newPersonSchema, roleChangeBlocked, type PersonRole } from "@/lib/people";
import { createAdminClient } from "@/lib/supabase/admin";

export type AddPersonState = {
  ok: boolean | null;
  message: string;
  fieldErrors: Partial<Record<"fullName" | "email" | "role" | "password", string>>;
  values: { fullName?: string; email?: string; role?: string };
  at?: number;
};

export type RoleState = { ok: boolean | null; message: string; at?: number };

async function adminOnly(action: string): Promise<{ error: string; user?: undefined } | { error?: undefined; user: { id: string; fullName: string } }> {
  const auth = await authorizeAction();
  if (!auth.ok) return { error: auth.message };
  if (!auth.user.isAdmin) {
    await logEvent({ type: "people_refused", status: "info", message: `${auth.user.fullName} tried to ${action} without admin rights.`, actorId: auth.user.id });
    return { error: "Only an admin can manage people." };
  }
  return { user: auth.user };
}

function done() {
  revalidatePath("/admin/people");
  refresh();
}

export async function addPersonAction(_prev: AddPersonState, formData: FormData): Promise<AddPersonState> {
  const values = { fullName: String(formData.get("fullName") ?? ""), email: String(formData.get("email") ?? ""), role: String(formData.get("role") ?? "") };
  const a = await adminOnly("add a person");
  if (!a.user) return { ok: false, message: a.error, fieldErrors: {}, values, at: Date.now() };

  const parsed = newPersonSchema.safeParse({ ...values, password: String(formData.get("password") ?? "") });
  if (!parsed.success) {
    const fieldErrors: AddPersonState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof AddPersonState["fieldErrors"];
      fieldErrors[key] ??= issue.message;
    }
    return { ok: false, message: "Check the highlighted fields.", fieldErrors, values, at: Date.now() };
  }
  const p = parsed.data;
  const db = createAdminClient();

  // 1. The login. Confirmed straight away, so they can sign in with the temporary password.
  const created = await db.auth.admin.createUser({ email: p.email, password: p.password, email_confirm: true, user_metadata: { full_name: p.fullName } });
  if (created.error || !created.data.user) {
    const msg = created.error?.message ?? "no user returned";
    const exists = /already|registered|exists/i.test(msg);
    await logEvent({ type: "person_add_failed", status: "error", message: `Could not add ${p.fullName} (${p.email}): ${exists ? "the email already has a login" : msg}.`, actorId: a.user.id, detail: { email: p.email, role: p.role, error: msg } });
    return {
      ok: false,
      message: exists ? `${p.email} already has a login. Change their role in the list instead.` : "The login could not be created. Nothing was saved. Try again, or check Supabase Auth on the Health page.",
      fieldErrors: exists ? { email: "This email already has a login." } : {},
      values,
      at: Date.now(),
    };
  }
  const id = created.data.user.id;

  // 2. The profile: the sign-up trigger makes one as a salesperson; set the chosen role (upsert in case the trigger did not run).
  const profile = await db.from("profiles").upsert({ id, full_name: p.fullName, role: p.role, is_admin: p.role === "admin" }, { onConflict: "id" }).select("id");
  if (profile.error || !profile.data?.length) {
    // Undo the login so there is no half-made account that cannot use the app.
    await db.auth.admin.deleteUser(id).catch(() => undefined);
    await logEvent({ type: "person_add_failed", status: "error", message: `Could not save the profile for ${p.fullName} (${p.email}); the login was removed again.`, actorId: a.user.id, detail: { email: p.email, role: p.role, error: profile.error?.message } });
    return { ok: false, message: "Their profile could not be saved, so nothing was added. Try again.", fieldErrors: {}, values, at: Date.now() };
  }

  await logEvent({ type: "person_added", status: "success", message: `${a.user.fullName} added ${p.fullName} (${p.email}) as ${p.role === "admin" ? "an admin" : `a ${p.role}`}.`, actorId: a.user.id, detail: { person_id: id, email: p.email, role: p.role } });
  done();
  return { ok: true, message: `${p.fullName} was added as ${p.role === "admin" ? "an admin" : `a ${p.role}`}. Give them the temporary password in person; they can sign in now.`, fieldErrors: {}, values: {}, at: Date.now() };
}

export async function changeRoleAction(_prev: RoleState, formData: FormData): Promise<RoleState> {
  const a = await adminOnly("change a role");
  if (!a.user) return { ok: false, message: a.error, at: Date.now() };
  const targetId = String(formData.get("id") ?? "");
  const to = formData.get("role");
  if (!isRole(to)) return { ok: false, message: "Choose a role.", at: Date.now() };

  const db = createAdminClient();
  const current = await db.from("profiles").select("full_name, role").eq("id", targetId).maybeSingle();
  if (current.error) return { ok: false, message: "The list could not be read. Refresh the page and try again.", at: Date.now() };
  const from = current.data && isRole(current.data.role) ? (current.data.role as PersonRole) : null;
  const blocked = roleChangeBlocked(a.user.id, targetId, from, to);
  if (blocked) return { ok: false, message: blocked, at: Date.now() };

  // Conditional update: only if the role is still what this page read, so two admins never overwrite each other.
  const upd = await db.from("profiles").update({ role: to, is_admin: to === "admin" }).eq("id", targetId).eq("role", from as string).select("id");
  const name = current.data?.full_name ?? "This person";
  if (upd.error || !upd.data?.length) {
    await logEvent({ type: "role_change_failed", status: "error", message: `Could not change ${name} from ${from} to ${to}${upd.error ? `: ${upd.error.message}` : ": their role changed meanwhile"}.`, actorId: a.user.id, detail: { person_id: targetId, from, to } });
    return { ok: false, message: upd.error ? "The role could not be saved. Nothing changed. Try again." : "Someone changed this role meanwhile. The list now shows the latest.", at: Date.now() };
  }
  await logEvent({ type: "role_changed", status: "success", message: `${a.user.fullName} changed ${name} from ${from} to ${to}.`, actorId: a.user.id, detail: { person_id: targetId, from, to } });
  done();
  return { ok: true, message: `${name} is now ${to === "admin" ? "an admin" : `a ${to}`}.`, at: Date.now() };
}
