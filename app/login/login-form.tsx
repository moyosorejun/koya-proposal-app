"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { PasswordField } from "@/components/ui/password-field";
import { signIn, type SignInState } from "./actions";

const initialState: SignInState = { error: null, email: "" };

export function LoginForm() {
  const next = useSearchParams().get("next") ?? "";
  const [state, formAction, pending] = useActionState(signIn, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="next" value={next} />

      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        required
        readOnly={pending}
        // key: the field is re-created with the email kept after a failed attempt.
        key={state.email}
        defaultValue={state.email}
      />

      <PasswordField label="Password" name="password" autoComplete="current-password" required readOnly={pending} />

      {state.error && <Alert>{state.error}</Alert>}

      <Button type="submit" fullWidth className="h-10" pending={pending} pendingLabel="Signing in...">
        Sign in
      </Button>
    </form>
  );
}
