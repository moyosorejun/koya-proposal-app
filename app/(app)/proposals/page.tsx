import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FigureCard } from "@/components/ui/figure-card";
import { AlertIcon, PenLineIcon, PlusIcon, RotateIcon, SearchIcon, SendIcon, StampIcon, ZapIcon } from "@/components/ui/icons";
import { JourneyRail } from "@/components/ui/journey-rail";
import { ClientTile, Person } from "@/components/ui/person";
import { RefreshButton } from "@/components/ui/refresh-button";
import { Skeleton, SkeletonRows } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/status-chip";
import { WaitingStrip } from "@/components/ui/waiting-strip";
import { requireTeamMember } from "@/lib/auth";
import { recoverStuckQuietly } from "@/lib/proposal/watchdog";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/cn";
import {
  figures,
  filterRows,
  greeting,
  moreWaiting,
  normaliseQuery,
  parseTab,
  relativeTime,
  ROLE_WORD,
  rowView,
  TABS,
  tabCounts,
  waitingFor,
  type TabKey,
  type WaitingKind,
} from "@/lib/proposal/dashboard";
import { DASHBOARD_LIMIT, loadDashboard } from "@/lib/proposal/dashboard-data";
import { PromiseLine } from "@/components/ui/promise-line";
import { viewerTimeZone } from "@/lib/time-zone-server";

export const metadata: Metadata = { title: "Proposals | Koya Proposals" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ProposalsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto w-full max-w-[1120px] px-5 pt-7 pb-20 sm:px-10 sm:pt-9">
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading proposals" className="flex flex-col gap-7">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-3.5 w-36" />
        <Skeleton className="h-9 w-72" />
      </div>
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[132px] rounded-stat" />
        ))}
      </div>
      <SkeletonRows rows={5} label="Loading proposals" />
    </div>
  );
}

const WAITING_ICON: Record<WaitingKind, React.ReactNode> = {
  approve: <StampIcon size={18} />,
  send_failed: <AlertIcon size={18} />,
  changes: <PenLineIcon size={18} />,
  send: <SendIcon size={18} />,
  generation_failed: <RotateIcon size={18} />,
  gaps: <PenLineIcon size={18} />,
  submit: <StampIcon size={18} />,
};

/** The dashboard address for a tab and search, keeping only what is set. */
function dashboardHref(tab: TabKey, query: string): string {
  const sp = new URLSearchParams();
  if (tab !== "all") sp.set("tab", tab);
  if (query) sp.set("q", query);
  const s = sp.toString();
  return s ? `/proposals?${s}` : "/proposals";
}

async function Dashboard({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireTeamMember();
  const params = await searchParams;
  const tab = parseTab(params.tab);
  const query = normaliseQuery(params.q);
  const timeZone = await viewerTimeZone();
  await io();
  const now = new Date();
  const firstName = user.fullName.trim().split(/\s+/)[0] || user.fullName;
  const today = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone });

  // The stuck check across all proposals (A20). Cheap when nothing is stuck; never throws.
  await recoverStuckQuietly(createAdminClient, { source: "dashboard" });
  const data = await loadDashboard();

  const header = (
    <div className="mb-7 flex animate-fade-in flex-wrap items-end justify-between gap-5">
      <div>
        <p className="mb-1.5 text-[13.5px] text-faint">{today}</p>
        <h1 className="font-serif text-[34px] leading-[1.1] font-medium tracking-[-0.015em] text-ink">
          {greeting(now, timeZone)}, {firstName}
        </h1>
        <PromiseLine className="mt-3" />
      </div>
      {user.role !== "admin" && (
        <ButtonLink href="/proposals/new" className="h-10">
          <PlusIcon /> New proposal
        </ButtonLink>
      )}
    </div>
  );

  if (!data.ok) {
    return (
      <>
        {header}
        <Alert title="Could not load proposals." action={<RefreshButton />}>
          Check your connection, then try again. If it keeps failing, an admin can check the database on the Health page.
        </Alert>
      </>
    );
  }

  const { rows, facts } = data;
  const viewer = { id: user.id, role: user.role };

  if (rows.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          title="No proposals yet"
          action={
            user.role === "admin" ? undefined : (
              <ButtonLink href="/proposals/new">
                <PlusIcon /> New proposal
              </ButtonLink>
            )
          }
        >
          Start with the notes from a discovery call. Claude drafts the proposal, you shape it, an approver signs it off, and it goes to the client.
        </EmptyState>
      </>
    );
  }

  const figs = figures(rows, facts, now);
  const waiting = waitingFor(rows, facts, viewer, now);
  const counts = tabCounts(rows);
  const visible = filterRows(rows, tab, query);

  return (
    <>
      {header}

      <section aria-label="At a glance" className="mb-9 grid animate-fade-in grid-cols-2 gap-3.5 [animation-delay:50ms] lg:grid-cols-4">
        <FigureCard tone="teal" icon={<PenLineIcon />} label="Open drafts" value={figs.openDrafts.value} detail={figs.openDrafts.detail} href={dashboardHref("drafting", "")} />
        <FigureCard tone="amber" icon={<StampIcon />} label="Awaiting approval" value={figs.awaiting.value} detail={figs.awaiting.detail} href={dashboardHref("awaiting", "")} />
        <FigureCard tone="green" icon={<SendIcon />} label="Sent, last 7 days" value={figs.sentWeek.value} detail={figs.sentWeek.detail} href={dashboardHref("sent", "")} />
        <FigureCard tone="blue" icon={<ZapIcon />} label="Intake to sent" value={figs.intakeToSent.value} unit={figs.intakeToSent.unit} detail={figs.intakeToSent.detail} />
      </section>

      {waiting[0] && (
        <div className="mb-6">
          <WaitingStrip
            icon={WAITING_ICON[waiting[0].kind]}
            title={waiting[0].title}
            detail={waiting[0].detail}
            actionLabel={waiting[0].actionLabel}
            href={`/proposals/${waiting[0].proposalId}`}
            more={moreWaiting(waiting)}
          />
        </div>
      )}

      <div className="mb-1 flex animate-fade-in flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line [animation-delay:100ms]">
        <nav aria-label="Filter proposals" className="-mb-px flex max-w-full gap-3 overflow-x-auto text-[14px] sm:text-[15px] [scrollbar-width:none] sm:gap-[22px] [&::-webkit-scrollbar]:hidden">
          {TABS.map((t) => {
            const on = t.key === tab;
            return (
              <Link
                key={t.key}
                href={dashboardHref(t.key, query)}
                scroll={false}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "border-b-2 pt-2.5 pb-3 whitespace-nowrap transition-colors",
                  on ? "border-primary font-semibold text-primary" : "border-transparent font-medium text-soft hover:text-ink",
                )}
              >
                {"short" in t ? (
                  <>
                    <span className="sm:hidden">{t.short}</span>
                    <span className="hidden sm:inline">{t.label}</span>
                  </>
                ) : (
                  t.label
                )}
                <span className={cn("tabular ml-[5px] font-medium", on ? "text-primary" : "text-faint")}>{counts[t.key]}</span>
              </Link>
            );
          })}
        </nav>
        <Form action="/proposals" scroll={false} role="search" className="mb-2 flex w-full items-center gap-2 rounded-control border border-line bg-surface px-2.5 text-[13.5px] focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25 sm:w-[220px]">
          {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
          <SearchIcon className="shrink-0 text-faint" />
          <label htmlFor="q" className="sr-only">
            Search clients
          </label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={query}
            maxLength={100}
            placeholder="Search clients"
            className="h-8 min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-faint focus-visible:outline-none"
          />
        </Form>
      </div>

      {visible.length === 0 ? (
        <div className="py-14 text-center">
          <p className="font-serif text-xl text-ink">{query ? `No proposals match "${query}"` : "Nothing here right now"}</p>
          <p className="mt-1 text-soft">
            {query ? "Check the spelling, or search by the client's or the company's name." : "Proposals move into this tab as their status changes."}
          </p>
          <Link href={query ? dashboardHref(tab, "") : "/proposals"} scroll={false} className="mt-3 inline-block font-semibold text-primary hover:underline">
            {query ? "Clear the search" : "Show all proposals"}
          </Link>
        </div>
      ) : (
        <div className="animate-fade-in overflow-x-auto [animation-delay:150ms]">
          <table className="w-full border-collapse text-left">
            <caption className="sr-only">
              Proposals{tab !== "all" ? `, ${TABS.find((t) => t.key === tab)?.label}` : ""}
              {query ? `, matching ${query}` : ""}
            </caption>
            <thead>
              <tr className="border-b border-line text-[12px] text-faint">
                <th scope="col" className="px-3 py-3 font-semibold">
                  Client
                </th>
                <th scope="col" className="hidden px-3 py-3 font-semibold md:table-cell">
                  Progress
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Status
                </th>
                <th scope="col" className="hidden px-3 py-3 font-semibold lg:table-cell">
                  Owner
                </th>
                <th scope="col" className="hidden px-3 py-3 text-right font-semibold sm:table-cell">
                  Updated
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r, i) => {
                const v = rowView(r, facts, viewer, now);
                const owner = facts.people.get(r.created_by);
                return (
                  <tr key={r.id} className="row relative border-b border-line transition-colors hover:bg-row-hover">
                    <td className="px-3 py-3.5">
                      <div className="flex items-center gap-3">
                        <ClientTile company={r.company_name} />
                        <div className="min-w-0">
                          {/* The company link covers the whole row, so a click anywhere on the row opens the proposal. */}
                          <Link
                            href={`/proposals/${r.id}`}
                            className="font-semibold text-ink after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary"
                          >
                            {r.company_name}
                          </Link>
                          <p className="truncate text-[13px] text-faint">{r.client_name}</p>
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-3 py-3.5 md:table-cell">
                      <JourneyRail status={r.status} order={Math.min(i, 12)} />
                    </td>
                    <td className="px-3 py-3.5">
                      <StatusChip status={r.status} changesRequested={v.changesRequested} uncertain={facts.uncertain.has(r.id)} detail={v.detail} detailAttention={v.attention} />
                    </td>
                    <td className="hidden px-3 py-3.5 lg:table-cell">
                      {owner ? <Person name={owner.name} role={owner.role} roleLabel={ROLE_WORD[owner.role]} /> : <span className="text-faint">Unknown</span>}
                    </td>
                    <td className="hidden px-3 py-3.5 text-right whitespace-nowrap sm:table-cell">
                      <time dateTime={r.updated_at} className="row-time tabular text-faint">
                        {relativeTime(r.updated_at, now, timeZone)}
                      </time>
                      <span className="row-quick animate-fade-in text-[13px] font-semibold text-primary" aria-hidden="true">
                        {v.quick} →
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length >= DASHBOARD_LIMIT && (
            <p className="mt-4 text-[13px] text-faint">Showing the {DASHBOARD_LIMIT} most recently updated proposals. Older ones are kept, with their full history, but not listed here.</p>
          )}
        </div>
      )}
    </>
  );
}
