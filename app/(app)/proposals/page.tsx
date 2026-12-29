import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { JourneyRail } from "@/components/ui/journey-rail";
import { RefreshButton } from "@/components/ui/refresh-button";
import { SkeletonRows } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/status-chip";
import { requireUser } from "@/lib/auth";
import { isProposalStatus } from "@/lib/status";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Proposals | Koya Proposals" };

export default function ProposalsPage() {
  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink">Proposals</h1>
          <p className="mt-1 text-soft">Every proposal your team is drafting, approving or has sent.</p>
        </div>
        <ButtonLink href="/proposals/new">New proposal</ButtonLink>
      </div>
      <Suspense fallback={<SkeletonRows rows={4} label="Loading proposals" />}>
        <ProposalList />
      </Suspense>
    </main>
  );
}

async function ProposalList() {
  await requireUser();

  // Read as the signed-in user, so this also proves the read grant and RLS policy work.
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("proposals")
    .select("id, company_name, client_name, status, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return (
      <Alert title="Could not load proposals." action={<RefreshButton />}>
        Check your connection, then try again. If it keeps failing, an admin can check the database on the Health page.
      </Alert>
    );
  }

  if (data.length === 0) {
    return (
      <EmptyState title="No proposals yet" action={<ButtonLink href="/proposals/new">New proposal</ButtonLink>}>
        This is where your team&apos;s proposals appear, from first draft to sent, with their status at a glance.
      </EmptyState>
    );
  }

  return (
    <ul className="divide-y divide-line rounded-panel border border-line bg-surface shadow-lift">
      {data.map((p) => (
        <li key={p.id} className="relative flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-page">
          <div>
            <Link href={`/proposals/${p.id}`} className="font-semibold text-ink after:absolute after:inset-0 hover:underline">
              {p.company_name}
            </Link>
            <p className="text-sm text-faint">{p.client_name}</p>
          </div>
          {isProposalStatus(p.status) && (
            <div className="flex items-center gap-4">
              <JourneyRail status={p.status} />
              <StatusChip status={p.status} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
