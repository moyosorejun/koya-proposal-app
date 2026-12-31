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
      {/* Icon with its name underneath, so it is easy to find even with the sidebar collapsed (Mo, 31 Dec). */}
      <button
        type="submit"
        title="Sign out"
        className="flex flex-col items-center gap-0.5 rounded-control px-1.5 py-1 text-[11.5px] leading-none font-semibold text-soft hover:bg-hover hover:text-ink"
      >
        <LogOutIcon size={17} />
        <span>Sign out</span>
      </button>
    </form>
  );
}
