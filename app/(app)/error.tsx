"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

// Shown when a signed-in page fails to load (for example, the database is unreachable, or a page
// opened before a new version went live sends a request the new version no longer knows).
// 08: say what happened and what to do next. Never "Something went wrong".
// retry() fetches the page again from the server; reset() would only re-draw the same failed result.
export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="mx-auto w-full max-w-md px-5 pt-16 pb-20">
      <Card className="text-center">
        <h1 className="font-serif text-[22px] leading-snug text-ink">This page could not load its data</h1>
        <p className="mt-2 text-soft">
          Nothing was changed. Try again. If it keeps failing, an admin can check the database on the Health page.
        </p>
        <Button className="mt-6" onClick={() => retry()}>
          Try again
        </Button>
        {error.digest && <p className="mt-4 text-[12px] text-faint">Reference for the admin: {error.digest}</p>}
      </Card>
    </main>
  );
}
