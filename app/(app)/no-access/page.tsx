import type { Metadata } from "next";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MESSAGES } from "@/lib/auth";

export const metadata: Metadata = { title: "No access | Koya Proposals" };

type SearchParams = Promise<{ reason?: string | string[] }>;

export default function NoAccessPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto w-full max-w-md px-5 pt-16 pb-20">
      <Card className="text-center">
        <h1 className="font-serif text-[22px] leading-snug text-ink">You do not have access to this page</h1>
        <Suspense fallback={null}>
          <Reason searchParams={searchParams} />
        </Suspense>
        <ButtonLink href="/proposals" variant="secondary" className="mt-6">
          Back to proposals
        </ButtonLink>
      </Card>
    </main>
  );
}

async function Reason({ searchParams }: { searchParams: SearchParams }) {
  const { reason } = await searchParams;
  const text = reason === "setup" ? MESSAGES.noProfile : "Your role does not include this page.";
  return <p className="mt-2 text-soft">{text}</p>;
}
