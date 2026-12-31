"use client";

import { useActionState, useCallback, useEffect, useRef } from "react";
import { useToast } from "@/components/ui/toast";
import type { ActionState } from "../actions";

/**
 * useActionState plus a toast for each result: success uses the button's verb (08), errors stay until closed.
 *
 * The toast is shown inside the action, as soon as the server answers, not in an effect after the
 * next render. A successful action often changes the status, and the button that ran it is then no
 * longer on the page (Send becomes "Client page", Recover draft disappears), so an effect would never
 * run and the success message was lost (side-panel Phase 4a findings 1 and 10.2). The toast lives in
 * the layout, so it survives the button going away.
 */
export function useToastAction(
  run: (prev: ActionState, formData: FormData) => Promise<ActionState>,
  onSuccess?: () => void,
  { errorToast = true }: { errorToast?: boolean } = {},
) {
  const toast = useToast();
  // Kept in a ref so a new onSuccess on each render never changes the action itself.
  const after = useRef(onSuccess);
  useEffect(() => {
    after.current = onSuccess;
  }, [onSuccess]);
  const wrapped = useCallback(
    async (prev: ActionState, formData: FormData): Promise<ActionState> => {
      const result = await run(prev, formData);
      if (result.ok === true) {
        toast.show(result.message, "success");
        after.current?.();
      } else if (result.ok === false && errorToast) {
        toast.show(result.message, "error");
      }
      return result;
    },
    [run, toast, errorToast],
  );
  return useActionState(wrapped, idle);
}

export const idle: ActionState = { ok: null, message: "" };
