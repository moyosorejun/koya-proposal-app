import type { Metadata } from "next";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { ApprovalSeal } from "@/components/ui/approval-seal";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { JourneyRail } from "@/components/ui/journey-rail";
import { Skeleton, SkeletonRows } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/status-chip";
import { requireAdmin } from "@/lib/auth";
import { PROPOSAL_STATUSES } from "@/lib/status";
import { VARIANT_ORDER } from "@/lib/ui/tokens";
import { InteractiveDemo } from "./interactive-demo";

export const metadata: Metadata = { title: "UI kit | Koya Proposals" };

// D27: admin-only page showing every component in every state, to check them against 08.
export default function UiKitPage() {
  return (
    <Suspense fallback={<SkeletonRows rows={3} label="Loading UI kit" />}>
      <UiKit />
    </Suspense>
  );
}

const VARIANT_CLASSES = {
  blue: "bg-v-blue text-v-blue-ink",
  sun: "bg-v-sun text-v-sun-ink",
  mint: "bg-v-mint text-v-mint-ink",
  lilac: "bg-v-lilac text-v-lilac-ink",
} as const;

async function UiKit() {
  await requireAdmin();

  return (
    <main className="flex flex-col gap-8">
      <div>
        <h1 className="font-display text-3xl font-semibold text-ink">UI kit</h1>
        <p className="mt-1 text-soft">Every component from 08-ui-ux.md, in every state. Admin only.</p>
      </div>

      <Card title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button size="sm">Small</Button>
          <Button pending pendingLabel="Sending...">
            Send
          </Button>
        </div>
        <div className="mt-4">
          <Button disabledReason="Send is locked until an approver signs off">Send to client</Button>
        </div>
      </Card>

      <Card title="Status chips and journey rail">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PROPOSAL_STATUSES.map((status) => (
            <li key={status} className="flex items-center justify-between gap-3 rounded-control border border-line p-3">
              <StatusChip status={status} detail={status === "in_review" ? "2 gaps to fill" : null} />
              <JourneyRail status={status} />
            </li>
          ))}
          <li className="flex items-center justify-between gap-3 rounded-control border border-line p-3">
            <StatusChip status="in_review" changesRequested />
            <JourneyRail status="in_review" />
          </li>
          <li className="flex items-center justify-between gap-3 rounded-control border border-line p-3">
            <StatusChip status="send_failed" uncertain detail="SMTP timeout, retry ready" />
            <JourneyRail status="send_failed" />
          </li>
        </ul>
        <div className="mt-6">
          <JourneyRail status="pending_approval" withLabels className="max-w-lg" />
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          <Chip tone="info">Salesperson</Chip>
          <Chip tone="lilac">Admin</Chip>
          <Chip tone="attention">2 gaps</Chip>
          <Chip tone="neutral">AI draft</Chip>
        </div>
      </Card>

      <Card title="Variant shades and the approval seal">
        <div className="flex flex-wrap items-center gap-4">
          {VARIANT_ORDER.map((name, i) => (
            <div key={name} className={`flex w-40 flex-col gap-1 rounded-stat p-4 ${VARIANT_CLASSES[name]}`}>
              <span className="text-sm font-semibold">Stat {name}</span>
              <span className="tabular font-display text-3xl font-extrabold">{i + 2}</span>
            </div>
          ))}
          <ApprovalSeal date="29 Dec 2026" />
        </div>
      </Card>

      <Card title="Alerts">
        <div className="flex flex-col gap-3">
          <Alert title="Could not load proposals." action={<Button variant="secondary" size="sm">Try again</Button>}>
            Check your connection, then try again.
          </Alert>
          <Alert tone="attention">Pricing and timeline are missing.</Alert>
          <Alert tone="info">The draft was generated from the intake and your notes.</Alert>
          <Alert tone="success">Sent to the client.</Alert>
        </div>
      </Card>

      <InteractiveDemo />

      <Card title="Loading and empty states">
        <div className="flex flex-col gap-4">
          <div className="flex gap-3">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-4 w-1/5" />
          </div>
          <SkeletonRows rows={2} />
          <EmptyState title="No proposals yet">This is where your team&apos;s proposals appear.</EmptyState>
        </div>
      </Card>
    </main>
  );
}
