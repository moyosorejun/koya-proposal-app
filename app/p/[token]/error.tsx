"use client";

import { BrandMark } from "@/components/ui/icons";

// The client's page failed to load (for example, the database could not be reached). The client is
// outside Koya, so nothing internal is shown: no error text, no reference codes (row 15).
export default function ClientPageError() {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-20">
      <div className="max-w-md text-center">
        <p className="inline-flex items-center gap-2 text-[15px] font-bold text-ink">
          <BrandMark className="text-primary" /> Koya Talent
        </p>
        <h1 className="mt-5 font-serif text-[28px] font-medium text-ink">This page can&apos;t be shown right now</h1>
        <p className="mt-2 text-soft">Please try again in a minute, or reply to the email you received and we will send it to you directly.</p>
        <button type="button" onClick={() => window.location.reload()} className="mt-6 rounded-control bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-ink">
          Try again
        </button>
      </div>
    </main>
  );
}
