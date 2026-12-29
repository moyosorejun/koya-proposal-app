import Link from "next/link";
import { Suspense } from "react";
import { navItemsFor } from "@/components/shell/nav-items";
import { NavLinks, NavLinksStatic } from "@/components/shell/nav-links";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Skeleton } from "@/components/ui/skeleton";
import { ToastProvider } from "@/components/ui/toast";
import { Wordmark } from "@/components/ui/wordmark";
import { getAuthState, ROLE_LABELS } from "@/lib/auth";
import { signOut } from "./actions";

// The shell for every signed-in page (08 "Shell"). The part that reads the session sits
// inside <Suspense> (Cache Components), so the rest of the shell shows straight away.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <div className="flex min-h-full flex-1 flex-col">
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6">
            <Link href="/proposals" aria-label="koya.proposals, go to proposals" className="rounded-control">
              <Wordmark />
            </Link>
            <Suspense fallback={<ShellFallback />}>
              <ShellUser />
            </Suspense>
          </div>
        </header>
        {/* TEST MODE banner slot (A22): Phase 4 shows a full-width red banner here on every page when a failure is armed. */}
        <div className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-6">{children}</div>
      </div>
    </ToastProvider>
  );
}

function ShellFallback() {
  return (
    <>
      <NavLinksStatic items={navItemsFor(null)} />
      <div className="ml-auto flex items-center gap-3" role="status" aria-label="Loading your account">
        <Skeleton className="hidden h-4 w-28 sm:block" />
        <Skeleton className="h-6 w-20 rounded-full" />
        <Skeleton className="h-8 w-20 rounded-control" />
      </div>
    </>
  );
}

async function ShellUser() {
  const state = await getAuthState();
  if (state.status === "signed_out") return null;
  const user = state.status === "ok" ? state.user : null;

  return (
    <>
      <NavLinks items={navItemsFor(user)} />
      <div className="ml-auto flex items-center gap-2 text-sm sm:gap-3">
        {user ? (
          <>
            <span className="hidden font-semibold text-ink sm:inline">{user.fullName}</span>
            <Chip tone="info">{ROLE_LABELS[user.role]}</Chip>
            {user.isAdmin && <Chip tone="lilac">Admin</Chip>}
          </>
        ) : (
          <span className="text-soft">{state.status === "no_profile" ? state.email : null}</span>
        )}
        <form action={signOut}>
          <Button type="submit" variant="secondary" size="sm">
            Sign out
          </Button>
        </form>
      </div>
    </>
  );
}
