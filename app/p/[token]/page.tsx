import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";
import { MarkdownView } from "@/components/proposal/markdown-view";
import { ApprovalSeal } from "@/components/ui/approval-seal";
import { buttonClasses } from "@/components/ui/button";
import { Rings } from "@/components/ui/rings";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { logEvent } from "@/lib/events";
import { loadClientView, recordClientView } from "@/lib/proposal/client-view";
import { formatCallDate } from "@/lib/proposal/placeholders";
import { DOCUMENT_LAYOUT, type SectionKey } from "@/lib/proposal/sections";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { VARIANT_ORDER } from "@/lib/ui/tokens";

// The one public page (CLAUDE.md rule 3): read-only, reached by an unguessable token.
// Never indexed, never shows anything for a wrong, revoked or expired link (E32, E33, E45).
export const metadata: Metadata = {
  title: "Your proposal | Koya Talent",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Params = Promise<{ token: string }>;

const NUMBER_CLASSES = {
  blue: "bg-v-blue text-v-blue-ink",
  sun: "bg-v-sun text-v-sun-ink",
  mint: "bg-v-mint text-v-mint-ink",
  lilac: "bg-v-lilac text-v-lilac-ink",
} as const;

export default function ClientProposalPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<ClientSkeleton />}>
      <ClientProposal params={params} />
    </Suspense>
  );
}

function ClientSkeleton() {
  return (
    <div role="status" aria-label="Loading your proposal" className="mx-auto flex w-full max-w-[760px] flex-col gap-5 px-5 py-16">
      <Skeleton className="h-6 w-32" />
      <Skeleton className="h-12 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
      <Skeleton className="mt-8 h-40 w-full" />
    </div>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-5 py-20">
      <div className="max-w-md text-center">
        <p className="font-display text-lg font-extrabold text-primary">Koya Talent</p>
        <h1 className="mt-4 font-display text-2xl font-semibold text-ink">{title}</h1>
        <div className="mt-2 text-soft">{children}</div>
      </div>
    </main>
  );
}

async function ClientProposal({ params }: { params: Params }) {
  const { token } = await params;
  const db = createAdminClient();
  const view = await loadClientView(db, token);

  if (view.kind === "not_found") notFound();
  if (view.kind === "revoked") {
    return (
      <Notice title="This link is no longer active">
        <p>If you still need the proposal, reply to the email you received and we will send a new link.</p>
      </Notice>
    );
  }
  if (view.kind === "expired") {
    return (
      <Notice title="This proposal link has expired">
        <p>Proposal links stay open for 30 days. Please contact {view.salespersonName} at Koya Talent for an up-to-date version.</p>
      </Notice>
    );
  }

  const { proposal: p, sections } = view;
  const byKey = new Map(sections.map((s) => [s.key, s.content]));

  // A23 / E44: count the view after the page is sent. Signed-in team members are not counted.
  const userAgent = (await headers()).get("user-agent");
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const isTeamMember = Boolean(claims?.claims?.sub);
  after(async () => {
    try {
      await recordClientView(createAdminClient(), p.id, { isTeamMember, userAgent });
    } catch (err) {
      await logEvent({ type: "client_view_log_failed", status: "error", message: "A client view could not be counted.", proposalId: p.id, detail: { error: err } });
    }
  });

  return (
    <div className="flex min-h-full flex-1 flex-col bg-surface">
      <header className="relative overflow-hidden bg-tint">
        <Rings className="pointer-events-none absolute -top-24 -right-24 size-80 text-primary/25" dashedClassName="text-primary/25" />
        <div className="relative mx-auto flex max-w-[760px] flex-col gap-6 px-5 pt-10 pb-12 sm:px-8 sm:pt-14">
          <p className="font-display text-lg font-extrabold tracking-tight text-primary">Koya Talent</p>
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[15px] font-semibold text-soft">Proposal for</p>
              <h1 className="font-display text-4xl leading-tight font-extrabold text-ink sm:text-5xl">{p.client_name}</h1>
              <p className="mt-1 text-lg text-soft">{p.company_name}</p>
              <p className="mt-4 text-[15px] text-soft">
                Prepared by <span className="font-semibold text-ink">{p.salesperson_name}</span> · Date: {formatCallDate(p.date_of_call)}
              </p>
            </div>
            {p.approved_at && <ApprovalSeal date={formatCallDate(p.approved_at.slice(0, 10))} />}
          </div>
          <a href={`/p/${token}/pdf`} className={cn(buttonClasses({ variant: "primary" }), "w-fit")} download>
            Download PDF
          </a>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-[760px] flex-col gap-12 px-5 py-12 sm:px-8">
        {DOCUMENT_LAYOUT.map((section, i) => (
          <section key={section.number} aria-labelledby={`s${section.number}`} className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <span className={cn("tabular grid size-10 shrink-0 place-items-center rounded-control font-display text-lg font-extrabold", NUMBER_CLASSES[VARIANT_ORDER[i % VARIANT_ORDER.length]])}>
                {section.number}
              </span>
              <h2 id={`s${section.number}`} className="font-display text-2xl font-semibold text-ink">
                {section.title}
              </h2>
            </div>
            {section.parts.map((part) => (
              <div key={part.key} className="flex flex-col gap-3">
                {part.subheading && <h3 className="font-display text-lg font-semibold text-ink">{part.subheading}</h3>}
                <MarkdownView source={byKey.get(part.key as SectionKey) ?? ""} large />
              </div>
            ))}
          </section>
        ))}

        <div className="border-t border-line pt-8 text-[17px] text-soft">
          <p>Warm regards,</p>
          <p className="mt-3 font-semibold text-ink">{p.salesperson_name}</p>
          <p>Koya Talent</p>
        </div>
      </main>

      <footer className="bg-primary text-white">
        <div className="mx-auto flex max-w-[760px] flex-col gap-1 px-5 py-8 sm:px-8">
          <p className="font-display text-lg font-semibold">Questions about this proposal?</p>
          <p className="text-white/90">Reply to the email from {p.salesperson_name} and we will get back to you.</p>
        </div>
      </footer>
    </div>
  );
}
