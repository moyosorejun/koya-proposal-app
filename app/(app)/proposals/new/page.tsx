import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRightIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { PROPOSAL_ROLES, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { IntakeForm } from "./intake-form";

export const metadata: Metadata = { title: "New proposal | Koya Proposals" };

// D31: generation runs inside the Generate request, so this page allows up to 300 seconds.
export const maxDuration = 300;

export default function NewProposalPage() {
  return (
    <main className="mx-auto w-full max-w-[820px] px-5 pt-7 pb-20 sm:px-10 sm:pt-9">
      <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1.5 text-[13.5px] text-faint">
        <Link href="/proposals" className="hover:text-ink">
          Proposals
        </Link>
        <ChevronRightIcon aria-hidden="true" />
        <span aria-current="page" className="font-semibold text-ink">
          New proposal
        </span>
      </nav>
      <h1 className="font-serif text-[34px] leading-[1.1] font-medium tracking-[-0.015em] text-ink">New proposal</h1>
      <p className="mt-2 mb-7 max-w-2xl text-soft">
        Three short steps from your discovery call notes. Claude drafts each section from these facts only; anything missing is marked for you to fill.
      </p>
      <Suspense fallback={<FormSkeleton />}>
        <FormForUser />
      </Suspense>
    </main>
  );
}

function FormSkeleton() {
  return (
    <div role="status" aria-label="Loading the form" className="flex flex-col gap-6">
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-[5px] rounded-full" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 rounded-panel border border-line bg-surface p-7 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-10 w-full rounded-control" />
          </div>
        ))}
      </div>
    </div>
  );
}

async function FormForUser() {
  // D62: an admin manages people, not proposals.
  const user = await requireRole(...PROPOSAL_ROLES);
  // D42: the active standard terms, offered on the Commercials step. If they cannot load, the form still works without them.
  const db = await createClient();
  const { data: terms } = await db.from("standard_terms").select("id, label, body").eq("active", true).order("position").order("label");
  // Salesperson name defaults to the signed-in user, and stays editable (A3, D3).
  return <IntakeForm userId={user.id} defaultSalesperson={user.fullName} terms={(terms ?? []) as { id: string; label: string; body: string }[]} />;
}
