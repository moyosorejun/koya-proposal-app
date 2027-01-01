"use client";

import { useEffect, useState } from "react";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

// Shown when a signed-in page fails to load or a click on it fails unexpectedly: for example, the
// database is unreachable, a page opened before a new version went live sends a request the new version
// no longer knows, or the session ended in another tab (E36).
// 08: say what happened and what to do next. Never "Something went wrong".
// On open it asks the server whether this person is still signed in: the proxy answers a signed-out
// visit with a redirect to sign-in, so a redirect here means the session has ended, and the message says
// so instead of blaming an update (edge-case run, 1 Jan).
// A full reload, not retry(): when a new version went live while the page was open, only a reload loads
// the new version, while retry() would ask the new server with the old page again.
export default function AppError({ error }: { error: Error & { digest?: string } }) {
  const [signedOut, setSignedOut] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(window.location.href, { method: "HEAD", redirect: "manual", cache: "no-store" })
      .then((r) => {
        if (live && (r.type === "opaqueredirect" || r.status === 401)) setSignedOut(true);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  if (signedOut) {
    const next = window.location.pathname + window.location.search;
    return (
      <main className="mx-auto w-full max-w-md px-5 pt-16 pb-20">
        <Card className="text-center">
          <h1 className="font-serif text-[22px] leading-snug text-ink">You have been signed out</h1>
          <p className="mt-2 text-soft">
            Your session ended, so nothing was saved. Text you were typing in a section or a new proposal is kept in this tab: sign in again here, then click Edit on that section to restore it.
          </p>
          {/* A plain link: a full page load, so the sign-in page starts fresh. */}
          <a href={`/login?next=${encodeURIComponent(next)}`} className={buttonClasses({ className: "mt-6" })}>
            Sign in again
          </a>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-md px-5 pt-16 pb-20">
      <Card className="text-center">
        <h1 className="font-serif text-[22px] leading-snug text-ink">This page could not finish</h1>
        <p className="mt-2 text-soft">
          The app may have been updated while this page was open. Reload the page and try again. Text you were typing in a section or a new proposal is kept in this tab; if you had clicked Generate, check Proposals first in case it went through. If it keeps failing, an admin can check the Health page.
        </p>
        <Button className="mt-6" onClick={() => window.location.reload()}>
          Reload page
        </Button>
        {error.digest && <p className="mt-4 text-[12px] text-faint">Reference for the admin: {error.digest}</p>}
      </Card>
    </main>
  );
}
