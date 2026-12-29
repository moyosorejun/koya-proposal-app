import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Proposals | Koya Proposals" };

export default function ProposalsPage() {
  return (
    <main>
      <h1 className="text-2xl font-semibold">Proposals</h1>
      <Suspense fallback={<p className="mt-6 text-sm text-zinc-500">Loading proposals...</p>}>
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
    .select("id, company_name, status, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    return (
      <p role="alert" className="mt-6 rounded-md bg-red-50 px-4 py-3 text-sm text-red-800">
        Could not load proposals. Refresh the page to try again.
      </p>
    );
  }

  if (data.length === 0) {
    return (
      <div className="mt-6 rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center text-zinc-600">
        No proposals yet. New proposals will appear here.
      </div>
    );
  }

  return (
    <ul className="mt-6 divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white">
      {data.map((p) => (
        <li key={p.id} className="flex justify-between px-4 py-3 text-sm">
          <span className="font-medium">{p.company_name}</span>
          <span className="text-zinc-600">{p.status}</span>
        </li>
      ))}
    </ul>
  );
}
