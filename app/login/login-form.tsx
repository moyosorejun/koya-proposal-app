"use client";

import { useActionState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { PasswordField } from "@/components/ui/password-field";
import { signIn, type SignInState } from "./actions";

const initialState: SignInState = { error: null, email: "" };

export function LoginForm() {
  const params = useSearchParams();
  const signedOut = params.get("signed_out") === "1";

  // After signing out, Back stops here (Mo, 1 Jan): the pages of the account that just signed out are
  // behind this point in the browser history, and a website cannot delete history, so pressing Back on
  // this page keeps you on it instead of stepping back into them.
  // The extra history step copies Next's own history state: a step without it makes Next reload the
  // whole page on Back, which showed as a flicker. With it, Back here changes nothing on screen.
  useEffect(() => {
    if (!signedOut) return;
    const stay = () => window.history.pushState(window.history.state, "", window.location.href);
    stay();
    window.addEventListener("popstate", stay);
    return () => window.removeEventListener("popstate", stay);
  }, [signedOut]);
  const next = params.get("next") ?? "";
  // The proxy or a page sends people here when the sign-in service did not answer (Phase 4a).
  const authDown = params.get("reason") === "auth_unavailable";
  const [state, formAction, pending] = useActionState(signIn, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="next" value={next} />

      {signedOut && !state.error && (
        <Alert tone="success" title="You have signed out">
          Your session has ended. Sign in again to continue.
        </Alert>
      )}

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

      {authDown && !state.error && (
        <Alert tone="attention" title="The sign-in service did not answer.">
          You may still be signed in. Your work is safe: wait a minute, then sign in again or go back to the page you were on.
        </Alert>
      )}
      {state.error && <Alert>{state.error}</Alert>}

      <Button type="submit" fullWidth className="h-10" pending={pending} pendingLabel="Signing in...">
        Sign in
      </Button>
    </form>
  );
}
