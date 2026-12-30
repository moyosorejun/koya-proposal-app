import type { Metadata } from "next";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { ApprovalSeal } from "@/components/ui/approval-seal";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { FigureCard } from "@/components/ui/figure-card";
import { PenLineIcon, SendIcon, StampIcon, ZapIcon } from "@/components/ui/icons";
import { ClientTile, Person } from "@/components/ui/person";
import { WaitingStrip } from "@/components/ui/waiting-strip";
import { JourneyRail } from "@/components/ui/journey-rail";
import { Skeleton, SkeletonRows } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/status-chip";
import { requireAdmin } from "@/lib/auth";
import { PROPOSAL_STATUSES } from "@/lib/status";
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

async function UiKit() {
  await requireAdmin();

  return (
    <main className="mx-auto flex w-full max-w-[1120px] flex-col gap-8 px-5 pt-7 pb-20 sm:px-10 sm:pt-9">
      <div>
        <h1 className="font-serif text-[30px] leading-tight text-ink">UI kit</h1>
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

      <Card title="Figures, waiting strip and people">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FigureCard tone="teal" icon={<PenLineIcon />} label="Open drafts" value={4} detail="2 with gaps to fill" />
          <FigureCard tone="amber" icon={<StampIcon />} label="Awaiting approval" value={2} detail="Oldest waiting 3 hours" />
          <FigureCard tone="green" icon={<SendIcon />} label="Sent, last 7 days" value={5} detail="3 opened by the client" />
          <FigureCard tone="blue" icon={<ZapIcon />} label="Intake to sent" value={null} detail="Shows after the first send" />
        </div>
        <div className="mt-5">
          <WaitingStrip icon={<StampIcon />} title="Northwind Logistics is waiting for your approval" detail="Submitted by Jordan Ellis 2 hours ago" actionLabel="Review" href="/ui-kit" more="and 1 more waiting" />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-6">
          <span className="flex items-center gap-3"><ClientTile company="Northwind Logistics" /><span className="text-sm font-medium text-ink">Northwind Logistics</span></span>
          <Person name="Jordan Ellis" roleLabel="Salesperson" role="salesperson" />
          <Person name="Ada Okafor" roleLabel="Approver" role="approver" />
        </div>
      </Card>

      <Card title="Approval seal">
        <div className="flex flex-wrap items-center gap-8">
          <ApprovalSeal date="29 Dec 2026" />
          <ApprovalSeal date="30 Dec 2026" by="Ada Okafor" stamp />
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
