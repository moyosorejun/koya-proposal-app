import type { Metadata } from "next";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { RefreshButton } from "@/components/ui/refresh-button";
import { SkeletonRows } from "@/components/ui/skeleton";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TermsEditor, type TermRow } from "./terms-editor";

export const metadata: Metadata = { title: "Standard terms | Koya Proposals" };

// D42: rates and terms set once by an admin, offered as picks on the intake's Commercials step.
export default function TermsPage() {
  return (
    <main className="mx-auto w-full max-w-[820px] px-5 pt-7 pb-20 sm:px-10 sm:pt-9">
      <h1 className="font-serif text-[34px] leading-[1.1] font-medium tracking-[-0.015em] text-ink">Standard terms</h1>
      <p className="mt-2 mb-7 max-w-2xl text-soft">
        Fees, guarantees and payment terms that salespeople can add to the pricing field with one click. Claude may use them, and the fact check accepts any price written here. These are examples until Koya supplies its real rates.
      </p>
      <Suspense fallback={<SkeletonRows rows={4} label="Loading standard terms" />}>
        <Terms />
      </Suspense>
    </main>
  );
}

async function Terms() {
  const user = await requireUser();
  const db = await createClient();
  const { data, error } = await db.from("standard_terms").select("id, label, body, position, active, updated_at").order("position").order("label");
  if (error) {
    return (
      <Alert title="Could not load the standard terms." action={<RefreshButton />}>
        Try again in a minute. If it keeps failing, the Phase 3 database update may not have been run yet.
      </Alert>
    );
  }
  return <TermsEditor terms={(data ?? []) as TermRow[]} canEdit={user.isAdmin} />;
}
