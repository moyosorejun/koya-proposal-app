import Link from "next/link";
import { Suspense } from "react";
import { getAuthState, ROLE_LABELS } from "@/lib/auth";
import { signOut } from "./actions";

// The shell for every signed-in page. The header part that reads the session sits
// inside <Suspense> (Cache Components), so the rest of the shell loads instantly.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-zinc-50">
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/proposals" className="font-semibold">
            Koya Proposals
          </Link>
          <Suspense fallback={<span className="text-sm text-zinc-400">...</span>}>
            <UserMenu />
          </Suspense>
        </div>
      </header>
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</div>
    </div>
  );
}

async function UserMenu() {
  const state = await getAuthState();
  if (state.status === "signed_out") return null;

  const label =
    state.status === "ok" ? (
      <>
        <span className="font-medium">{state.user.fullName}</span>
        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700">
          {ROLE_LABELS[state.user.role]}
        </span>
        {state.user.isAdmin && (
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">Admin</span>
        )}
      </>
    ) : (
      <span>{state.email}</span>
    );

  return (
    <div className="flex items-center gap-3 text-sm">
      {label}
      <form action={signOut}>
        <button type="submit" className="rounded-md border border-zinc-300 px-3 py-1 hover:bg-zinc-100">
          Sign out
        </button>
      </form>
    </div>
  );
}
