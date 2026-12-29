import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { ApprovalSeal } from "@/components/ui/approval-seal";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { FlashToast } from "@/components/ui/flash-toast";
import { JourneyRail } from "@/components/ui/journey-rail";
import { RefreshButton } from "@/components/ui/refresh-button";
import { Skeleton, SkeletonRows } from "@/components/ui/skeleton";
import { StatusChip } from "@/components/ui/status-chip";
import { requireUser } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { clientEmailSubject } from "@/lib/email/client-email";
import { pdfFilename } from "@/lib/pdf/proposal-pdf";
import { formatCallDate } from "@/lib/proposal/placeholders";
import { canApprove, canEdit, canGenerate, canRequestChanges, canSend, canSubmit } from "@/lib/proposal/rules";
import { DOCUMENT_LAYOUT, findNeedsInput, SECTION_LABELS, type SectionKey } from "@/lib/proposal/sections";
import { isProposalStatus, type ProposalStatus } from "@/lib/status";
import { createClient } from "@/lib/supabase/server";
import { ActionsPanel } from "./actions-panel";
import { SectionCard, type SectionView } from "./section-card";

export const metadata: Metadata = { title: "Proposal | Koya Proposals" };

// D31: Retry generation and Send run inside the request, so this page allows up to 300 seconds.
export const maxDuration = 300;

type Params = Promise<{ id: string }>;

const NOTICES = {
  generated: { text: "Draft generated", tone: "success" as const },
  generation_failed: { text: "The draft could not be generated. The reason is shown on the page; click Retry.", tone: "error" as const },
};

export default function ProposalPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<EditorSkeleton />}>
      <Editor params={params} />
    </Suspense>
  );
}

function EditorSkeleton() {
  return (
    <div className="flex flex-col gap-6" role="status" aria-label="Loading proposal">
      <Skeleton className="h-9 w-2/5" />
      <Skeleton className="h-3 w-full max-w-lg" />
      <SkeletonRows rows={4} />
    </div>
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Editor({ params }: { params: Params }) {
  const user = await requireUser();
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  // Read as the signed-in user (RLS read policies, D17): the page can never write.
  const db = await createClient();
  const { data: p, error } = await db
    .from("proposals")
    .select("id, created_by, client_name, client_email, company_name, date_of_call, salesperson_name, status, approved_by, approved_at, share_token, sent_at, expires_at, first_viewed_at, view_count, last_error, created_at")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return (
      <Alert title="Could not load this proposal." action={<RefreshButton />}>
        Check your connection, then try again.
      </Alert>
    );
  }
  if (!p || !isProposalStatus(p.status)) notFound();
  const status: ProposalStatus = p.status;

  const [sectionsRes, eventsRes, commentsRes, deliveriesRes, profilesRes, genRes] = await Promise.all([
    db.from("proposal_sections").select("id, key, content, current_version, position").eq("proposal_id", id).order("position"),
    db.from("proposal_events").select("id, type, status, message, created_at, actor_id").eq("proposal_id", id).order("created_at", { ascending: false }).limit(60),
    db.from("approval_comments").select("id, body, created_at, author_id").eq("proposal_id", id).order("created_at", { ascending: false }),
    db.from("deliveries").select("status, created_at").eq("proposal_id", id).order("created_at", { ascending: false }).limit(1),
    db.from("profiles").select("id, full_name"),
    db.from("proposal_events").select("detail").eq("proposal_id", id).eq("type", "generation_succeeded").order("created_at", { ascending: false }).limit(1),
  ]);

  const sections = sectionsRes.data ?? [];
  const sectionIds = sections.map((s) => s.id);
  const versionsRes = sectionIds.length
    ? await db.from("section_versions").select("section_id, version, source").in("section_id", sectionIds).order("version", { ascending: false })
    : { data: [] as { section_id: string; version: number; source: string }[] };
  const latestSource = new Map<string, string>();
  for (const v of versionsRes.data ?? []) if (!latestSource.has(v.section_id)) latestSource.set(v.section_id, v.source);

  const names = new Map((profilesRes.data ?? []).map((r) => [r.id as string, r.full_name as string]));
  const actor = { id: user.id, role: user.role };
  const facts = { status, createdBy: p.created_by as string };
  const isOwner = user.id === p.created_by;
  const totalGaps = sections.reduce((n, s) => n + findNeedsInput(s.content).length, 0);
  const comments = commentsRes.data ?? [];
  const changesRequested = status === "in_review" && comments.length > 0;
  const uncertain = deliveriesRes.data?.[0]?.status === "uncertain";
  const editBlocked = canEdit(actor, facts);

  const groupOf = new Map<SectionKey, string>();
  for (const s of DOCUMENT_LAYOUT) for (const part of s.parts) if (part.subheading) groupOf.set(part.key, `${s.number}. ${s.title}`);

  const views: SectionView[] = sections.map((s) => ({
    id: s.id,
    key: s.key,
    label: SECTION_LABELS[s.key as SectionKey] ?? s.key,
    group: groupOf.get(s.key as SectionKey) ?? null,
    content: s.content,
    version: s.current_version,
    source: latestSource.get(s.id) ?? null,
    gapCount: findNeedsInput(s.content).length,
  }));

  // Claude's own notes from the last generation (warnings and questions, some with no marker in the text).
  const genDetail = (genRes.data?.[0]?.detail ?? {}) as { notes?: unknown; gaps?: unknown };
  const rawNotes = Array.isArray(genDetail.notes) ? genDetail.notes : Array.isArray(genDetail.gaps) ? genDetail.gaps : [];
  const notes = rawNotes.filter((n): n is string => typeof n === "string").slice(0, 20);
  const showNotes = notes.length > 0 && status !== "sent" && status !== "sending";

  const showSeal = (status === "approved" || status === "sent" || status === "sending") && p.approved_at;

  return (
    <main className="flex flex-col gap-6">
      <Suspense fallback={null}>
        <FlashToast messages={NOTICES} />
      </Suspense>

      <Link href="/proposals" className="w-fit text-sm font-semibold text-primary-ink hover:underline">
        ← All proposals
      </Link>

      <header className="relative flex flex-col gap-4 rounded-panel border border-line bg-surface p-5 shadow-lift sm:flex-row sm:items-start sm:justify-between sm:p-6">
        <div className="flex min-w-0 flex-col gap-3">
          <div>
            <h1 className="font-display text-3xl font-semibold text-ink">{p.company_name}</h1>
            <p className="text-soft">
              {p.client_name} · {p.client_email} · call on {formatCallDate(p.date_of_call)} · owner {names.get(p.created_by) ?? p.salesperson_name}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip status={status} changesRequested={changesRequested} uncertain={uncertain} />
            {sections.length > 0 && <Chip tone="neutral">AI draft</Chip>}
            {sections.length > 0 && <Chip tone={totalGaps ? "attention" : "success"}>{totalGaps ? `${totalGaps} ${totalGaps === 1 ? "gap" : "gaps"} to fill` : "No gaps"}</Chip>}
            {status === "sent" && (
              <Chip tone="info">{p.first_viewed_at ? `Viewed by client · ${p.view_count} ${p.view_count === 1 ? "view" : "views"}` : "Not opened yet"}</Chip>
            )}
          </div>
          <JourneyRail status={status} withLabels className="max-w-xl" />
        </div>
        {showSeal && <ApprovalSeal date={formatCallDate(String(p.approved_at).slice(0, 10))} className="self-end sm:self-start" />}
      </header>

      {p.last_error && (status === "generation_failed" || status === "send_failed") && (
        <Alert title={status === "generation_failed" ? "The draft could not be generated." : "The proposal was not sent."}>{p.last_error}</Alert>
      )}
      {changesRequested && comments[0] && (
        <Alert tone="info" title={`Changes requested by ${names.get(comments[0].author_id) ?? "an approver"}`}>
          “{comments[0].body}”
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)_300px]">
        <nav aria-label="Sections" className="hidden lg:block">
          <ol className="sticky top-6 flex flex-col gap-1 text-sm">
            {views.map((s) => (
              <li key={s.key}>
                <a href={`#${s.key}`} className="flex items-center justify-between rounded-control px-3 py-1.5 font-medium text-soft hover:bg-surface hover:text-ink">
                  <span className={cn(s.group && "pl-3")}>{s.label}</span>
                  {s.gapCount > 0 && <span aria-label={`${s.gapCount} gaps`} className="size-2 rounded-full bg-sun" />}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="flex min-w-0 flex-col gap-5">
          {views.length === 0 ? (
            <Card className="text-center">
              <h2 className="font-display text-lg font-semibold text-ink">{status === "generating" ? "Claude is writing the draft" : "No draft yet"}</h2>
              <p className="mt-1 text-soft">
                {status === "generating"
                  ? "This page updates when it is ready. Reload in a minute if it does not."
                  : "Generate the draft to see the seven sections here."}
              </p>
            </Card>
          ) : (
            views.map((s) => <SectionCard key={s.id} proposalId={id} section={s} editBlockedReason={editBlocked} />)
          )}
        </div>

        <aside className="flex flex-col gap-5 lg:sticky lg:top-6 lg:self-start">
          <Card title="Next step">
            <ActionsPanel
              proposalId={id}
              status={status}
              isOwner={isOwner}
              isApprover={user.role === "approver"}
              reasons={{
                generate: canGenerate(actor, facts),
                submit: canSubmit(actor, facts, totalGaps),
                approve: canApprove(actor, facts),
                requestChanges: canRequestChanges(actor, facts),
                send: canSend(actor, facts),
              }}
              send={{
                to: p.client_email,
                subject: clientEmailSubject({ clientName: p.client_name, companyName: p.company_name, salespersonName: p.salesperson_name, proposalLink: "" }),
                linkPreview: "A private link to the client page, created when you send",
                pdfName: pdfFilename(p.company_name),
                uncertain,
              }}
            />
            {status === "sent" && p.share_token && (
              <div className="flex flex-col gap-2 text-sm text-soft">
                <p>Sent {p.sent_at ? formatCallDate(String(p.sent_at).slice(0, 10)) : ""}. The link works until {p.expires_at ? formatCallDate(String(p.expires_at).slice(0, 10)) : "it is revoked"}.</p>
                <ButtonLink href={`/p/${p.share_token}`} variant="secondary" size="sm" target="_blank">
                  Open the client page
                </ButtonLink>
                <p className="text-[13px] text-faint">Your own visits are not counted as client views.</p>
              </div>
            )}
          </Card>

          {showNotes && (
            <Card title="Notes from Claude">
              <p className="mb-3 text-[13px] text-faint">Things to check before you submit. They are not part of the proposal.</p>
              <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-soft">
                {notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </Card>
          )}

          <Card title="Activity">
            {(eventsRes.data ?? []).length === 0 ? (
              <p className="text-sm text-soft">Nothing logged yet.</p>
            ) : (
              <ol className="flex max-h-[28rem] flex-col gap-3 overflow-y-auto pr-1 text-sm">
                {(eventsRes.data ?? []).map((e) => (
                  <li key={e.id} className="flex gap-2.5">
                    <span
                      aria-hidden="true"
                      className={cn("mt-1.5 size-2 shrink-0 rounded-full", e.status === "error" ? "bg-bad-ink" : e.status === "success" ? "bg-mint-ink" : "bg-field")}
                    />
                    <div className="min-w-0">
                      <p className={cn("text-ink", e.status === "error" && "text-bad-ink")}>
                        {e.status === "error" && <span className="sr-only">Error: </span>}
                        {e.message}
                      </p>
                      <p className="tabular text-[12px] text-faint">
                        <time dateTime={e.created_at}>{new Date(e.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" })}</time>
                        {e.actor_id && names.get(e.actor_id) ? ` · ${names.get(e.actor_id)}` : ""}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </aside>
      </div>
    </main>
  );
}
