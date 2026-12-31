import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Suspense } from "react";
import { MarkdownView } from "@/components/proposal/markdown-view";
import { ApprovalSeal } from "@/components/ui/approval-seal";
import { buttonClasses } from "@/components/ui/button";
import { BrandMark, DownloadIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { appEnv } from "@/lib/env";
import { logEvent } from "@/lib/events";
import { notify } from "@/lib/notify";
import { loadClientView, logExpiredOnce, recordClientView } from "@/lib/proposal/client-view";
import { formatCallDate } from "@/lib/proposal/placeholders";
import { DOCUMENT_LAYOUT, type SectionKey } from "@/lib/proposal/sections";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// The one public page (CLAUDE.md rule 3): read-only, reached by an unguessable token.
// Never indexed, never shows anything for a wrong, revoked or expired link (E32, E33, E45).
export const metadata: Metadata = {
  title: "Your proposal | Koya Talent",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Params = Promise<{ token: string }>;

export default function ClientProposalPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<ClientSkeleton />}>
      <ClientProposal params={params} />
    </Suspense>
  );
}

function ClientSkeleton() {
  return (
    <div role="status" aria-label="Loading your proposal" className="mx-auto flex w-full max-w-[860px] flex-col gap-5 px-5 py-16 sm:px-8">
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
        <p className="inline-flex items-center gap-2 text-[15px] font-bold text-ink">
          <BrandMark className="text-primary" /> Koya Talent
        </p>
        <h1 className="mt-5 font-serif text-[28px] font-medium text-ink">{title}</h1>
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
        <p>If you still need the proposal, please contact {view.salespersonName} at Koya Talent, or reply to the email you received; replies go to them.</p>
      </Notice>
    );
  }
  if (view.kind === "unavailable") {
    return (
      <Notice title="This proposal is being updated">
        <p>Please contact {view.salespersonName} at Koya Talent, who will send you the current version.</p>
      </Notice>
    );
  }
  if (view.kind === "expired") {
    await logExpiredOnce(db, view.proposalId);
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
  // If the sign-in service is down this check must not stop the client reading: count the view instead.
  let isTeamMember = false;
  try {
    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();
    isTeamMember = Boolean(claims?.claims?.sub);
  } catch {
    isTeamMember = false;
  }
  after(async () => {
    try {
      const db = createAdminClient();
      const view = await recordClientView(db, p.id, { isTeamMember, userAgent });
      // A24: the owner hears about the first real client view only (later views just add to the count).
      if (view.counted && view.firstView) {
        let appBaseUrl: string | null = null;
        try {
          appBaseUrl = appEnv().APP_BASE_URL;
        } catch {
          appBaseUrl = null;
        }
        if (appBaseUrl) await notify(db, "client_viewed", p, { actorId: null, appBaseUrl });
        else await logEvent({ type: "notification_failed", status: "error", message: "The client-viewed notification was not sent: APP_BASE_URL is not set on the server.", proposalId: p.id });
      }
    } catch (err) {
      await logEvent({ type: "client_view_log_failed", status: "error", message: "A client view could not be counted.", proposalId: p.id, detail: { error: err } });
    }
  });

  return (
    <div className="flex min-h-full flex-1 flex-col bg-page">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-[860px] items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <span className="flex items-center gap-2.5 text-[15px] font-bold text-ink">
            <BrandMark className="text-primary" /> Koya Talent
          </span>
          <a href={`/p/${token}/pdf`} className={buttonClasses({ variant: "secondary" })} download>
            <DownloadIcon /> Download PDF
          </a>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[860px] px-3 py-8 sm:px-8 sm:py-12">
        <article aria-label={`Proposal for ${p.company_name}`} className="animate-fade-in overflow-hidden rounded-doc border border-line bg-paper shadow-doc">
          <header className="relative flow-root border-b border-line px-6 pt-12 pb-10 sm:px-16 sm:pt-16">
            {p.approved_at && <ApprovalSeal date={formatCallDate(p.approved_at.slice(0, 10))} className="float-right -mt-4 -mr-2 mb-3 ml-6 size-24 sm:-mt-6 sm:-mr-8 sm:size-28" />}
            <p className="text-[11px] font-bold tracking-[0.16em] text-primary">KOYA TALENT</p>
            <p className="mt-10 text-[13px] text-faint">Proposal for</p>
            <h1 className="mt-1 pr-24 font-serif text-[38px] leading-[1.05] font-medium tracking-[-0.015em] text-ink sm:pr-32 sm:text-[48px]">{p.client_name}</h1>
            <p className="mt-1 font-serif text-xl text-soft">{p.company_name}</p>
            <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-3 text-[13px] text-faint">
              <div>
                <dt>Prepared by</dt>
                <dd className="text-[14px] font-semibold text-ink">{p.salesperson_name}, Koya Talent</dd>
              </div>
              <div>
                <dt>Date</dt>
                <dd className="text-[14px] font-semibold text-ink">{formatCallDate(p.date_of_call)}</dd>
              </div>
              {p.expires_at && (
                <div>
                  <dt>Valid until</dt>
                  <dd className="text-[14px] font-semibold text-ink">{formatCallDate(p.expires_at.slice(0, 10))}</dd>
                </div>
              )}
            </dl>
          </header>

          {DOCUMENT_LAYOUT.map((section) => (
            <section key={section.number} aria-labelledby={`s${section.number}`} className="border-t border-line px-6 py-9 first-of-type:border-t-0 sm:px-16">
              <p className="text-[12px] font-semibold text-faint">{section.number}</p>
              <h2 id={`s${section.number}`} className="mt-1 mb-4 font-serif text-[27px] leading-tight font-medium tracking-[-0.01em] text-ink">
                {section.title}
              </h2>
              <div className="flex flex-col gap-6">
                {section.parts.map((part) => (
                  <div key={part.key} className="flex flex-col gap-3">
                    {part.subheading && <h3 className="font-serif text-[21px] font-medium text-ink">{part.subheading}</h3>}
                    <MarkdownView source={byKey.get(part.key as SectionKey) ?? ""} document />
                  </div>
                ))}
              </div>
            </section>
          ))}

          <footer className="border-t border-line px-6 py-9 font-serif text-[17.5px] text-soft sm:px-16">
            <p>Warm regards,</p>
            <p className="mt-3 font-semibold text-ink">{p.salesperson_name}</p>
            <p>Koya Talent</p>
          </footer>
        </article>

        <div className="mt-8 flex flex-col items-start gap-1 rounded-panel bg-primary px-6 py-6 text-white sm:px-8">
          <p className="font-serif text-xl">Questions about this proposal?</p>
          <p className="text-on-primary-faint">Reply to the email from {p.salesperson_name} and we will get back to you.</p>
        </div>
      </main>
    </div>
  );
}
