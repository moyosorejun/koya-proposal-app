import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { BarChart, SplitBars } from "@/components/ui/bar-chart";
import { Card } from "@/components/ui/card";
import { FigureCard } from "@/components/ui/figure-card";
import { ActivityIcon, LayoutListIcon, SendIcon, UsersIcon } from "@/components/ui/icons";
import { RefreshButton } from "@/components/ui/refresh-button";
import { SkeletonRows } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/auth";
import { byDay, stageCounts, successRate } from "@/lib/admin-overview";
import { createAdminClient } from "@/lib/supabase/admin";
import { viewerTimeZone } from "@/lib/time-zone-server";
import { BUDGET_USD, usd } from "@/lib/usage";

export const metadata: Metadata = { title: "Overview | Koya Proposals" };

const DAYS = 14;

// D62: the admin's home. How the site is used and whether it is healthy, in counts and totals only:
// no client names and no proposal text, because running the site does not need them.
export default function OverviewPage() {
  return (
    <main className="mx-auto w-full max-w-[1080px] px-5 pt-7 pb-20 sm:px-10 sm:pt-9">
      <h1 className="font-serif text-[34px] leading-[1.1] font-medium tracking-[-0.015em] text-ink">Overview</h1>
      <p className="mt-2 mb-7 max-w-2xl text-soft">How the site is being used and whether it is healthy. Totals only: proposal content stays with the sales team.</p>
      <Suspense fallback={<SkeletonRows rows={6} label="Loading the overview" />}>
        <Overview />
      </Suspense>
    </main>
  );
}

async function Overview() {
  await requireAdmin();
  const timeZone = await viewerTimeZone();
  const db = createAdminClient();
  const now = new Date();
  const since = new Date(now.getTime() - DAYS * 86_400_000).toISOString();

  const [people, proposals, calls, deliveries, signIns, peopleEvents] = await Promise.all([
    db.from("profiles").select("role, created_at"),
    db.from("proposals").select("status, created_at, sent_at, view_count"),
    db.from("ai_calls").select("created_at, cost_usd, status, duration_ms"),
    db.from("deliveries").select("status, created_at"),
    db.from("proposal_events").select("type, created_at").in("type", ["signed_in", "sign_in_failed"]).gte("created_at", since),
    db.from("proposal_events").select("message, status, created_at").in("type", ["person_added", "role_changed", "person_add_failed", "role_change_failed"]).order("created_at", { ascending: false }).limit(6),
  ]);

  const failed = [people, proposals, calls, deliveries, signIns].some((r) => r.error);
  if (failed || !people.data || !proposals.data || !calls.data || !deliveries.data || !signIns.data) {
    return (
      <Alert title="The overview could not be read." action={<RefreshButton />}>
        The database may be unreachable. Open the Health page to see which service is down, then refresh.
      </Alert>
    );
  }

  const roles = { salesperson: 0, approver: 0, admin: 0 } as Record<string, number>;
  for (const p of people.data) roles[p.role] = (roles[p.role] ?? 0) + 1;
  const sentTotal = proposals.data.filter((p) => p.status === "sent").length;
  const views = proposals.data.reduce((n, p) => n + (p.view_count ?? 0), 0);
  const opened = proposals.data.filter((p) => p.status === "sent" && (p.view_count ?? 0) > 0).length;
  const spend = calls.data.reduce((n, c) => n + Number(c.cost_usd ?? 0), 0);
  const callOk = calls.data.filter((c) => c.status === "success").length;
  const mailOk = deliveries.data.filter((d) => d.status === "sent").length;
  const mailDone = deliveries.data.filter((d) => d.status !== "sending").length;
  const okSignIns = signIns.data.filter((e) => e.type === "signed_in");
  const badSignIns = signIns.data.filter((e) => e.type === "sign_in_failed");
  const avgSeconds = calls.data.length ? Math.round(calls.data.reduce((n, c) => n + (c.duration_ms ?? 0), 0) / calls.data.length / 100) / 10 : null;
  const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone });

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <FigureCard tone="teal" icon={<UsersIcon />} label="People" value={people.data.length} detail={`${roles.salesperson} sales, ${roles.approver} approvers, ${roles.admin} admin`} href="/admin/people" />
        <FigureCard tone="blue" icon={<LayoutListIcon />} label="Proposals started" value={proposals.data.length} detail={`${proposals.data.filter((p) => p.created_at >= since).length} in the last ${DAYS} days`} />
        <FigureCard tone="green" icon={<SendIcon />} label="Sent to clients" value={sentTotal} detail={`${opened} opened by the client, ${views} views in all`} />
        <FigureCard tone="amber" icon={<ActivityIcon />} label="Claude calls" value={calls.data.length} detail={`${successRate(callOk, calls.data.length) ?? 0}% succeeded${avgSeconds !== null ? `, ${avgSeconds}s on average` : ""}`} href="/admin/health" />
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card title={`Proposals started per day (last ${DAYS} days)`}>
          <BarChart title="Proposals started per day" bars={byDay(proposals.data, (p) => p.created_at, DAYS, now, timeZone)} />
        </Card>
        <Card title={`Sign-ins per day (last ${DAYS} days)`}>
          <BarChart title="Successful sign-ins per day" bars={byDay(okSignIns, (e) => e.created_at, DAYS, now, timeZone)} />
          <p className="mt-3 text-[13px] text-soft">
            {badSignIns.length === 0 ? "No failed sign-ins in this period." : `${badSignIns.length} failed sign-in${badSignIns.length === 1 ? "" : "s"} in this period.`}{" "}
            <Link href="/admin/health" className="font-semibold text-primary hover:underline">
              Details on Health
            </Link>
          </p>
        </Card>
        <Card title={`Claude spend per day (last ${DAYS} days)`}>
          <BarChart title="Claude spend per day in US dollars" bars={byDay(calls.data, (c) => c.created_at, DAYS, now, timeZone, (c) => Number(c.cost_usd ?? 0))} format={usd} tone="sun" />
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-[13.5px]">
              <span className="text-ink">Budget used</span>
              <span className="tabular font-semibold text-ink">
                {usd(spend)} of ${BUDGET_USD}
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-draft" role="img" aria-label={`${((spend / BUDGET_USD) * 100).toFixed(2)}% of the budget used`}>
              <div className="h-full rounded-full bg-sun" style={{ width: `${Math.min(100, Math.max(1, (spend / BUDGET_USD) * 100))}%` }} />
            </div>
          </div>
        </Card>
        <Card title="Where proposals are now">
          <SplitBars title="Proposals per stage" rows={stageCounts(proposals.data.map((p) => p.status))} />
          <p className="mt-4 text-[13px] text-soft">
            Emails: {mailOk} delivered of {mailDone} attempts{mailDone ? ` (${successRate(mailOk, mailDone)}%)` : ""}.
          </p>
        </Card>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <Card title="Team by role" action={<Link href="/admin/people" className="text-[13.5px] font-semibold text-primary hover:underline">Manage people</Link>}>
          <SplitBars
            title="People per role"
            rows={[
              { key: "salesperson", label: "Salespeople", value: roles.salesperson },
              { key: "approver", label: "Approvers", value: roles.approver },
              { key: "admin", label: "Admins", value: roles.admin },
            ]}
          />
        </Card>
        <Card title="Recent people changes">
          {peopleEvents.error ? (
            <p className="text-[13.5px] text-soft">The list could not be read. Refresh the page.</p>
          ) : !peopleEvents.data?.length ? (
            <p className="text-[13.5px] text-soft">No one has been added or changed yet. Add people on the People page.</p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {peopleEvents.data.map((e, i) => (
                <li key={i} className="text-[13.5px]">
                  <span className={e.status === "error" ? "text-bad-ink" : "text-ink"}>{e.message}</span>
                  <span className="block text-[12px] text-faint">{when(e.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
