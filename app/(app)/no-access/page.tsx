import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MESSAGES } from "@/lib/auth";

export const metadata: Metadata = { title: "No access | Koya Proposals" };

type SearchParams = Promise<{ reason?: string | string[] }>;

export default function NoAccessPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto max-w-md rounded-xl border border-zinc-200 bg-white p-8 text-center">
      <h1 className="text-xl font-semibold">You do not have access to this page</h1>
      <Suspense fallback={null}>
        <Reason searchParams={searchParams} />
      </Suspense>
      <Link href="/proposals" className="mt-6 inline-block text-sm underline">
        Back to proposals
      </Link>
    </main>
  );
}

async function Reason({ searchParams }: { searchParams: SearchParams }) {
  const { reason } = await searchParams;
  const text = reason === "setup" ? MESSAGES.noProfile : "Your role does not include this page.";
  return <p className="mt-2 text-sm text-zinc-600">{text}</p>;
}
