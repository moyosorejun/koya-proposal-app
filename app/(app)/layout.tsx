import Link from "next/link";
import { cache, Suspense } from "react";
import { MobileMenu } from "@/components/shell/mobile-menu";
import { navItemsFor } from "@/components/shell/nav-items";
import { TimeZoneSync } from "@/components/shell/time-zone-sync";
import { NavLinks, NavLinksStatic } from "@/components/shell/nav-links";
import { ButtonLink } from "@/components/ui/button";
import { LogOutIcon, PlusIcon } from "@/components/ui/icons";
import { Initials } from "@/components/ui/person";
import { Skeleton } from "@/components/ui/skeleton";
import { ToastProvider } from "@/components/ui/toast";
import { Wordmark } from "@/components/ui/wordmark";
import { getAuthState, ROLE_LABELS, type CurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./actions";

// The shell for every signed-in page (Koya Studio, D45): a left sidebar on wide screens,
// a top bar with a Menu sheet below 768px (the sheet holds the same sidebar). The parts that read the session sit inside
// <Suspense> (Cache Components), so the frame shows straight away.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <TimeZoneSync />
      <div className="grid min-h-full flex-1 md:grid-cols-[224px_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface px-3 py-[18px] md:flex">
          <SidebarBody />
        </aside>

        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface px-4 md:hidden">
          <Link href="/proposals" aria-label="Koya Proposals, go to proposals" className="rounded-control">
            <Wordmark />
          </Link>
          <MobileMenu>
            <SidebarBody inSheet />
          </MobileMenu>
        </header>

        {/* TEST MODE banner slot (A22): Phase 4 shows a full-width red banner here on every page when a failure is armed. */}
        <div className="min-w-0">{children}</div>
      </div>
    </ToastProvider>
  );
}

function SidebarBody({ inSheet = false }: { inSheet?: boolean }) {
  return (
    <>
      {!inSheet && (
        <Link href="/proposals" aria-label="Koya Proposals, go to proposals" className="mb-[22px] block rounded-control px-2 pt-0.5">
          <Wordmark />
        </Link>
      )}
      <ButtonLink href="/proposals/new" className="mx-1 mb-[18px]">
        <PlusIcon /> New proposal
      </ButtonLink>
      <Suspense fallback={<SidebarFallback />}>
        <SidebarUser />
      </Suspense>
    </>
  );
}

function SidebarFallback() {
  return (
    <>
      <NavLinksStatic items={navItemsFor(null)} />
      <div className="mt-auto flex items-center gap-2.5 border-t border-line px-2 pt-3" role="status" aria-label="Loading your account">
        <Skeleton className="size-7 rounded-full" />
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-2.5 w-16" />
        </div>
      </div>
    </>
  );
}

/** How many proposals wait for this approver's decision (never their own, A2). One cheap count. */
const approvalsWaiting = cache(async (user: CurrentUser): Promise<number> => {
  if (user.role !== "approver") return 0;
  const db = await createClient();
  const { count, error } = await db
    .from("proposals")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending_approval")
    .neq("created_by", user.id);
  return error ? 0 : (count ?? 0);
});

async function SidebarUser() {
  const state = await getAuthState();
  if (state.status === "signed_out") return null;
  const user = state.status === "ok" ? state.user : null;
  const approvals = user ? await approvalsWaiting(user) : 0;

  return (
    <>
      <NavLinks items={navItemsFor(user, { approvals })} />
      <div className="mt-auto flex items-center gap-2.5 border-t border-line px-2 pt-3">
        {user ? (
          <>
            <Initials name={user.fullName} role={user.role} />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[13.5px] font-semibold text-ink">{user.fullName}</p>
              <p className="text-[12px] text-faint">
                {ROLE_LABELS[user.role]}
                {user.isAdmin ? " · Admin" : ""}
              </p>
            </div>
          </>
        ) : (
          <p className="min-w-0 flex-1 truncate text-[13px] text-soft">{state.status === "no_profile" ? state.email : null}</p>
        )}
        <form action={signOut}>
          <button type="submit" aria-label="Sign out" title="Sign out" className="grid size-8 place-items-center rounded-control text-faint hover:bg-hover hover:text-ink">
            <LogOutIcon />
          </button>
        </form>
      </div>
    </>
  );
}
