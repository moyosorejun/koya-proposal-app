import Link from "next/link";
import { cache, Suspense } from "react";
import { MobileMenu } from "@/components/shell/mobile-menu";
import { navItemsFor } from "@/components/shell/nav-items";
import { HistoryGuard } from "@/components/shell/history-guard";
import { TimeZoneSync } from "@/components/shell/time-zone-sync";
import { NavLinks, NavLinksStatic } from "@/components/shell/nav-links";
import { ButtonLink } from "@/components/ui/button";
import { PlusIcon } from "@/components/ui/icons";
import { SignOutButton } from "@/components/shell/sign-out-button";
import { SystemBanners } from "@/components/shell/system-banners";
import { SIDEBAR_INIT_SCRIPT, SidebarToggle } from "@/components/shell/sidebar-toggle";
import { Initials } from "@/components/ui/person";
import { Skeleton } from "@/components/ui/skeleton";
import { ToastProvider } from "@/components/ui/toast";
import { Wordmark } from "@/components/ui/wordmark";
import { getAuthState, ROLE_LABELS, type CurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// The shell for every signed-in page (Koya Studio, D45): a left sidebar on wide screens,
// a top bar with a Menu sheet below 768px (the sheet holds the same sidebar). The parts that read the session sit inside
// <Suspense> (Cache Components), so the frame shows straight away.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <TimeZoneSync />
      <HistoryGuard />
      {/* Applies a collapsed sidebar before the first paint (no jump). */}
      <script dangerouslySetInnerHTML={{ __html: SIDEBAR_INIT_SCRIPT }} />
      <div className="grid min-h-full flex-1 md:grid-cols-[var(--nav-w)_minmax(0,1fr)] md:transition-[grid-template-columns] md:duration-200">
        <aside className="app-sidebar sticky top-0 hidden h-dvh flex-col overflow-hidden border-r border-line bg-surface px-3 py-[18px] md:flex">
          <SidebarBody />
        </aside>

        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-surface px-4 md:hidden">
          <Link href="/proposals" aria-label="Koya Talent Proposals, go to proposals" className="rounded-control">
            <Wordmark />
          </Link>
          <MobileMenu>
            <SidebarBody inSheet />
          </MobileMenu>
        </header>

        <div className="min-w-0">
          {/* TEST MODE and test-inbox banners (A22, D56) on every page. Streams in; never blocks the page. */}
          <Suspense fallback={null}>
            <SystemBanners />
          </Suspense>
          {children}
        </div>
      </div>
    </ToastProvider>
  );
}

function SidebarBody({ inSheet = false }: { inSheet?: boolean }) {
  return (
    <>
      {!inSheet && (
        <Link href="/proposals" aria-label="Koya Talent Proposals, go to proposals" className="nav-center mb-[22px] flex rounded-control px-2 pt-0.5">
          <Wordmark />
        </Link>
      )}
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
  if (state.status === "signed_out" || state.status === "auth_unavailable") return null;
  const user = state.status === "ok" ? state.user : null;
  const approvals = user ? await approvalsWaiting(user) : 0;

  return (
    <>
      {user?.role !== "admin" && (
        <ButtonLink href="/proposals/new" aria-label="New proposal" title="New proposal" className="mx-1 mb-[18px]">
          <PlusIcon /> <span className="nav-text">New proposal</span>
        </ButtonLink>
      )}
      <NavLinks items={navItemsFor(user, { approvals })} />
      {/* Open by default; "Collapse" sits just above the account row. Desktop only: the mobile sheet has its own close. */}
      <div className="mt-auto hidden pb-2 md:block">
        <SidebarToggle />
      </div>
      {/* The account row never hides: collapsed, it stacks the initials above Sign out (Mo, 31 Dec). */}
      <div className="nav-stack mt-auto flex items-center gap-2.5 border-t border-line px-1 pt-3 md:mt-0">
        {user ? (
          <>
            <Initials name={user.fullName} role={user.role} />
            <div className="nav-text min-w-0 flex-1 leading-tight">
              <p className="truncate text-[13.5px] font-semibold text-ink">{user.fullName}</p>
              <p className="text-[12px] text-faint">
                {ROLE_LABELS[user.role]}
                {user.isAdmin && user.role !== "admin" ? " · Admin" : ""}
              </p>
            </div>
          </>
        ) : (
          <p className="nav-text min-w-0 flex-1 truncate text-[13px] text-soft">{state.status === "no_profile" ? state.email : null}</p>
        )}
        <SignOutButton />
      </div>
    </>
  );
}
