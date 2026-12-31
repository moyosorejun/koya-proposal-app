"use client";

import "./globals.css";

// The last safety net (row 5): shown only if the root layout itself fails, so it brings its own
// <html> and <body>. Plain words, a reload, nothing internal. Pages normally use their own error.tsx.
export default function GlobalError() {
  return (
    <html lang="en">
      <body className="flex min-h-dvh items-center justify-center bg-page px-5 text-ink">
        <title>Koya Proposals is not available right now</title>
        <main className="max-w-md text-center">
          <p className="text-[15px] font-bold">Koya Talent</p>
          <h1 className="mt-4 font-serif text-[28px] leading-tight font-medium">This page can&apos;t be shown right now</h1>
          <p className="mt-2 text-soft">Please wait a minute and try again. If you work at Koya and it keeps failing, an admin can check the Health page.</p>
          <button type="button" onClick={() => window.location.reload()} className="mt-6 rounded-control bg-primary px-4 py-2 text-sm font-semibold text-white">
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
