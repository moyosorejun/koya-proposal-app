"use client";

// Shown when a signed-in page fails to load (for example, the database is unreachable).
export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-md rounded-xl border border-red-200 bg-white p-8 text-center">
      <h1 className="text-xl font-semibold">This page could not load</h1>
      <p className="mt-2 text-sm text-zinc-600">
        Something went wrong while loading your data. Try again. If it keeps happening, check the
        health page or tell an admin.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white"
      >
        Try again
      </button>
    </main>
  );
}
