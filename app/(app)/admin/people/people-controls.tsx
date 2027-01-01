"use client";

import { useActionState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, inputClasses } from "@/components/ui/field";
import { PasswordField } from "@/components/ui/password-field";
import { ROLE_HELP, ROLES, type PersonRole } from "@/lib/people";
import { useToastAction } from "../../proposals/[id]/use-action-toast";
import { addPersonAction, changeRoleAction, type AddPersonState } from "./actions";

const LABEL: Record<PersonRole, string> = { salesperson: "Salesperson", approver: "Approver", admin: "Admin" };

/** One row's role picker. Saving is a separate click, so a slip of the mouse never changes a role. */
export function RoleForm({ id, role, isSelf }: { id: string; role: PersonRole; isSelf: boolean }) {
  const [, save, saving] = useToastAction(changeRoleAction);
  if (isSelf) return <span className="text-[13px] text-faint">Your own role cannot be changed here</span>;
  return (
    <form action={save} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <label className="sr-only" htmlFor={`role-${id}`}>
        Role
      </label>
      <select id={`role-${id}`} name="role" defaultValue={role} className={`${inputClasses} w-[150px] py-1.5 text-[14px]`}>
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {LABEL[r]}
          </option>
        ))}
      </select>
      <Button type="submit" variant="secondary" size="sm" pending={saving} pendingLabel="Saving...">
        Save role
      </Button>
    </form>
  );
}

const start: AddPersonState = { ok: null, message: "", fieldErrors: {}, values: {} };

export function AddPersonForm() {
  const [state, add, adding] = useActionState(addPersonAction, start);
  const v = state.values;
  return (
    <form action={add} className="flex flex-col gap-4" key={state.ok ? state.at : "form"}>
      {state.ok === true && <Alert tone="success" title="Added">{state.message}</Alert>}
      {state.ok === false && <Alert title="Not added">{state.message}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" name="fullName" requiredNote defaultValue={v.fullName ?? ""} error={state.fieldErrors.fullName} autoComplete="off" />
        <Field label="Email" name="email" type="email" requiredNote defaultValue={v.email ?? ""} error={state.fieldErrors.email} hint="For this demo, use a koyaops+ address so notifications reach the test inbox." autoComplete="off" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="new-role" className="text-sm font-semibold text-ink">
            Role
          </label>
          <select id="new-role" name="role" defaultValue={v.role || "salesperson"} className={inputClasses} aria-invalid={Boolean(state.fieldErrors.role) || undefined}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {LABEL[r]}
              </option>
            ))}
          </select>
          {state.fieldErrors.role && <p className="text-sm font-medium text-bad-ink">{state.fieldErrors.role}</p>}
        </div>
        <PasswordField label="Temporary password" name="password" autoComplete="new-password" error={state.fieldErrors.password} />
      </div>
      <ul className="flex flex-col gap-1 text-[13px] text-soft">
        {ROLES.map((r) => (
          <li key={r}>
            <span className="font-semibold text-ink">{LABEL[r]}:</span> {ROLE_HELP[r]}
          </li>
        ))}
      </ul>
      <div>
        <Button type="submit" pending={adding} pendingLabel="Adding...">
          Add person
        </Button>
      </div>
    </form>
  );
}
