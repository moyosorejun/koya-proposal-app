"use client";

import { useEffect } from "react";
import { clearDrafts } from "@/lib/intake-steps";

/** After Generate creates the proposal, the intake draft has done its job: remove it from this tab.
 *  The form keeps the draft until this point, so a failed Generate request never loses the typing. */
export function ClearIntakeDraft() {
  useEffect(() => {
    const notice = new URLSearchParams(window.location.search).get("notice");
    if (notice === "generated" || notice === "generation_failed") {
      try {
        clearDrafts(window.sessionStorage);
      } catch {
        // Storage blocked: nothing was saved, so nothing to clear.
      }
    }
  }, []);
  return null;
}
