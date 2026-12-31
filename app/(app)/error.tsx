"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

// Shown when a signed-in page fails to load (for example, the database is unreachable, or a page
// opened before a new version went live sends a request the new version no longer knows).
// 08: say what happened and what to do next. Never "Something went wrong".
// A full reload, not retry(): when a new version went live while the page was open, only a reload loads
// the new version, while retry() would ask the new server with the old page again.
export default function AppError({ error }: { error: Error & { digest?: string } }) {
  return (
    <main className="mx-auto w-full max-w-md px-5 pt-16 pb-20">
      <Card className="text-center">
        <h1 className="font-serif text-[22px] leading-snug text-ink">This page could not finish</h1>
        <p className="mt-2 text-soft">
          The app may have been updated while this page was open. Reload the page and try again. What you typed on a new proposal is kept in this tab; if you had clicked Generate, check Proposals first in case it went through. If it keeps failing, an admin can check the Health page.
        </p>
        <Button className="mt-6" onClick={() => window.location.reload()}>
          Reload page
        </Button>
        {error.digest && <p className="mt-4 text-[12px] text-faint">Reference for the admin: {error.digest}</p>}
      </Card>
    </main>
  );
}
