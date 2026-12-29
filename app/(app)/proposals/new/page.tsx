import type { Metadata } from "next";
import { Suspense } from "react";
import { SkeletonRows } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { IntakeForm } from "./intake-form";

export const metadata: Metadata = { title: "New proposal | Koya Proposals" };

// D31: generation runs inside the Generate request, so this page allows up to 300 seconds.
export const maxDuration = 300;

export default function NewProposalPage() {
  return (
    <main className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl font-semibold text-ink">New proposal</h1>
        <p className="mt-1 text-soft">
          Enter the discovery call details. Claude drafts each section from these facts only; anything missing is marked for you to fill.
        </p>
      </div>
      <Suspense fallback={<SkeletonRows rows={5} label="Loading the form" />}>
        <FormForUser />
      </Suspense>
    </main>
  );
}

async function FormForUser() {
  const user = await requireUser();
  // Salesperson name defaults to the signed-in user, and stays editable (A3, D3).
  return <IntakeForm defaultSalesperson={user.fullName} />;
}
