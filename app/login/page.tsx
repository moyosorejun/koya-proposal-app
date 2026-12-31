import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Wordmark } from "@/components/ui/wordmark";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in | Koya Proposals" };

// Sample covers for the login panel. These are made-up companies: no client data may show before sign-in.
const COVERS = [
  ["Meridian Labs", "Research hires 2027", "#2F7D5B"],
  ["Brightside Retail", "Seasonal hiring plan", "#B4412F"],
  ["Harbourline Hotels", "Front-of-house recruitment", "#B7791F"],
  ["Atlas Fintech", "Engineering team build", "#3B6FB6"],
  ["Northgate Logistics", "Warehouse leadership search", "#0D4651"],
  ["Lumen Clinics", "Clinic expansion hiring", "#6B5BA8"],
] as const;

// No sign-up link: accounts are created by an admin in Supabase (public sign-up is off).
export default function LoginPage() {
  return (
    <main className="grid min-h-dvh flex-1 bg-surface lg:grid-cols-2">
      <section aria-label="About Koya Proposals" className="hidden flex-col overflow-hidden bg-primary px-[52px] py-11 text-white lg:flex">
        <Wordmark inverse />
        <h1 className="mt-auto max-w-[460px] font-serif text-[46px] leading-[1.08] font-normal tracking-[-0.015em]">
          From discovery call to a signed-off proposal, the same day.
        </h1>
        <p className="mt-4 mb-10 max-w-[420px] text-base text-on-primary-faint">
          Claude drafts it, your team shapes it, an approver signs it off, and the client gets a page worth reading.
        </p>
        <div aria-hidden="true" className="glide-pause -mx-[52px] overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent)]">
          <div className="glide flex w-max gap-5 pt-1.5 pb-3">
            {[...COVERS, ...COVERS].map(([company, line, colour], i) => (
              <div key={i} className="flex h-[208px] w-[156px] shrink-0 flex-col rounded-[4px] bg-[#FFFDF8] px-3.5 py-4 shadow-[0_14px_30px_-16px_rgba(0,0,0,0.6)] transition-transform hover:-translate-y-1">
                <span className="text-[8.5px] font-bold tracking-[0.14em] text-primary">KOYA TALENT</span>
                <span className="mt-7 mb-2.5 h-0.5 w-6" style={{ background: colour }} />
                <span className="font-serif text-[17px] leading-[1.15] text-ink">{company}</span>
                <span className="mt-1.5 text-[9.5px] text-faint">{line}</span>
                <span className="mt-auto flex justify-between border-t border-line pt-[7px] text-[8.5px] text-faint">
                  <span>Proposal</span>
                  <span>Approved</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="flex flex-col items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-[360px]">
          <div className="mb-10 lg:hidden">
            <Wordmark />
          </div>
          <h2 className="font-serif text-[30px] leading-tight font-medium text-ink">Sign in</h2>
          <p className="mt-1 text-faint">Use your Koya Talent account.</p>
          {/* Says what the tool is and its one promise, on every screen width (the left panel is hidden on phones). */}
          <p className="mt-3 mb-7 text-[13.5px] text-soft">
            The Koya sales team&rsquo;s proposal tool. Claude drafts, and nothing reaches a client until an approver signs it off.
          </p>
          <Suspense fallback={<LoginFormSkeleton />}>
            <LoginForm />
          </Suspense>
          <p className="mt-8 text-[13px] text-faint">No account yet? Ask an admin to add you. Accounts are not open for sign-up.</p>
        </div>
      </section>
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
