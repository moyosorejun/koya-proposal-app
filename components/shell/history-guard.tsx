"use client";

import { useEffect } from "react";

/**
 * Back and Forward must never show a signed-in page from the browser's memory (Mo, 1 Jan).
 * Browsers keep recent pages in a back/forward cache and show them again without asking the server,
 * so after signing out, or after signing in as someone else, Back could show the earlier account's
 * screen. When a page comes back that way, this reloads it, so the server checks the session again:
 * signed out goes to the sign-in page, and another account only ever sees its own pages.
 */
export function HistoryGuard() {
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);
  return null;
}
