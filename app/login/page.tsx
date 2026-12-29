import type { Metadata } from "next";
import { Suspense } from "react";
import { Rings } from "@/components/ui/rings";
import { Skeleton } from "@/components/ui/skeleton";
import { Wordmark } from "@/components/ui/wordmark";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in | Koya Proposals" };

// No sign-up link: accounts are created by an admin in Supabase (public sign-up is off).
export default function LoginPage() {
  return (
    <main className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-16">
      {/* 08: geometric accents only on login, empty states, the client cover and the "Waiting on you" card. */}
      <Rings className="pointer-events-none absolute -top-28 -right-28 size-[22rem] text-primary/20" dashedClassName="text-sun" />
      <Rings className="pointer-events-none absolute -bottom-36 -left-36 size-[26rem] text-primary/10" />

      <div className="relative w-full max-w-sm rounded-panel border border-line bg-surface p-8 shadow-lift">
        <Wordmark className="text-2xl" />
        <h1 className="mt-6 font-display text-2xl font-semibold text-ink">Sign in</h1>
        <p className="mt-1 mb-6 text-soft">Use your Koya Talent account to draft, approve and send proposals.</p>
        <Suspense fallback={<LoginFormSkeleton />}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}

function LoginFormSkeleton() {
  return (
    <div role="status" aria-label="Loading sign-in form" className="flex flex-col gap-5">
      {[0, 1].map((i) => (
        <div key={i} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-10 w-full rounded-control" />
        </div>
      ))}
      <Skeleton className="h-10 w-full rounded-control" />
    </div>
  );
}
