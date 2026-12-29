"use client";

import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/toast";
import type { ActionState } from "../actions";

/** Shows each action result once as a toast: success uses the button's verb (08), errors stay until closed. */
export function useActionToast(state: ActionState, onSuccess?: () => void) {
  const toast = useToast();
  const seen = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (state.ok === null || !state.at || seen.current === state.at) return;
    seen.current = state.at;
    toast.show(state.message, state.ok ? "success" : "error");
    if (state.ok) onSuccess?.();
  }, [state, toast, onSuccess]);
}

export const idle: ActionState = { ok: null, message: "" };
