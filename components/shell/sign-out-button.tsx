"use client";

import { clearDrafts } from "@/lib/intake-steps";
import { LogOutIcon } from "@/components/ui/icons";

/** A plain form post to a fixed URL, so it still works on a page opened before a new version went live.
 *  It also removes any intake draft in this tab, so the next person to sign in here never sees it. */
export function SignOutButton() {
  return (
    <form
      method="post"
      action="/auth/sign-out"
      onSubmit={() => {
        try {
          clearDrafts(window.sessionStorage);
        } catch {
          // Storage blocked: nothing was saved.
        }
      }}
    >
      <button type="submit" aria-label="Sign out" title="Sign out" className="grid size-8 place-items-center rounded-control text-faint hover:bg-hover hover:text-ink">
        <LogOutIcon />
      </button>
    </form>
  );
}
