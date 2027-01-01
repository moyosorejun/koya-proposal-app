import type { Metadata } from "next";
import Link from "next/link";
import { io } from "next/cache";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { ApprovalSeal } from "@/components/ui/approval-seal";
import { RoleTag } from "@/components/ui/chip";
import { FlashToast } from "@/components/ui/flash-toast";
import { ChevronRightIcon } from "@/components/ui/icons";
import { Initials } from "@/components/ui/person";
import { RefreshButton } from "@/components/ui/refresh-button";
import { Skeleton } from "@/components/ui/skeleton";
import { Chip } from "@/components/ui/chip";
import { usd } from "@/lib/usage";
import { StatusChip } from "@/components/ui/status-chip";
import { requireTeamMember } from "@/lib/auth";
import { recoverStuckQuietly } from "@/lib/proposal/watchdog";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/cn";
import { clientEmailSubject } from "@/lib/email/client-email";
import { mailSettings } from "@/lib/email/send";
import { pdfFilename } from "@/lib/pdf/proposal-pdf";
import { relativeTime, ROLE_WORD } from "@/lib/proposal/dashboard";
import { changedUnitDetails, changesSince, milestones, nextStepNote, openNotes, roleVerb, showChangesSince } from "@/lib/proposal/editor-view";
import { contentFingerprint } from "@/lib/proposal/fingerprint";
import { formatCallDate } from "@/lib/proposal/placeholders";
import { countFlags, flagsFor, loadFactContext, stillPresent, type FactContext } from "@/lib/proposal/fact-context";
import { LOCK_WINDOW_MS } from "@/lib/proposal/editor-view";
import { canApprove, canDismissFlag, canManageLink, canRegenerate, changesUnanswered, canEdit, canGenerate, canRequestChanges, canSend, canSubmit } from "@/lib/proposal/rules";
import { DOCUMENT_LAYOUT, findNeedsInput, gapMarkers, SECTION_KEYS, SECTION_LABELS, type SectionKey } from "@/lib/proposal/sections";
import { isProposalStatus, type ProposalStatus } from "@/lib/status";
import { createClient } from "@/lib/supabase/server";
import { viewerTimeZone } from "@/lib/time-zone-server";
import { ActivityAll } from "./activity-all";
import { PreviewButton } from "./preview-button";
import { ActionsPanel } from "./actions-panel";
import { ClientLink } from "./client-link";
import { ContentsMenu, type ContentsItem } from "./contents-menu";
import { FactCheckPanel } from "./fact-check-panel";
import { GapAnswers } from "./gap-answers";
import { AutoRefresh, SinceSeconds } from "./live-status";
import { ClearIntakeDraft } from "@/components/clear-intake-draft";
import { SectionCard, type SectionView } from "./section-card";

export const metadata: Metadata = { title: "Proposal | Koya Proposals" };

// D31: Retry generation and Send run inside the request, so this page allows up to 300 seconds.
export const maxDuration = 300;

type Params = Promise<{ id: string }>;

const NOTICES = {
  generated: { text: "Draft generated", tone: "success" as const },
  generation_failed: { text: "The draft could not be generated. The reason is shown on the page; click Retry generation.", tone: "error" as const },
};

/** The seal stamps (animates) only when the approval is this fresh, i.e. right after clicking Approve. */
const STAMP_WINDOW_MS = 90_000;
const NEXT_STEP_ID = "next-step-note";

export default function ProposalPage({ params }: { params: Params }) {
  return (
    <>
      <ClearIntakeDraft />
      <Suspense fallback={<EditorSkeleton />}>
        <Editor params={params} />
      </Suspense>
    </>
  );
}

function EditorSkeleton() {
  return (
    <div role="status" aria-label="Loading proposal">
      <div className="flex h-14 items-center gap-4 border-b border-line px-7">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-6 w-32 rounded-full" />
      </div>
      <div className="mx-auto mt-8 max-w-[740px] px-4">
        <div className="rounded-doc border border-line bg-paper px-8 py-12 sm:px-16">
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="mt-10 h-3 w-20" />
          <Skeleton className="mt-2 h-10 w-2/3" />
          <Skeleton className="mt-3 h-5 w-1/3" />
          <div className="mt-12 flex flex-col gap-3">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        </div>
      </div>
    </div>
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fmtDate = (iso: string | null) => (iso ? formatCallDate(String(iso).slice(0, 10)) : "");

async function Editor({ params }: { params: Params }) {
  const user = await requireTeamMember();
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  // Read as the signed-in user (RLS read policies, D17): the page can never write.
  const db = await createClient();
  // The stuck check for this proposal (A20): a crash or a stopped function is repaired before the
  // page decides what to show, so Retry is offered instead of a spinner that never ends. Never throws.
  await recoverStuckQuietly(createAdminClient, { source: "page", proposalId: id });
  const { data: p, error } = await db
    .from("proposals")
    .select(
      "id, created_by, client_name, client_email, company_name, date_of_call, salesperson_name, intake, status, status_changed_at, approved_by, approved_at, share_token, share_revoked, sent_at, expires_at, first_viewed_at, view_count, last_error, created_at",
    )
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return (
      <div className="mx-auto max-w-[740px] px-4 py-10">
        <Alert title="Could not load this proposal." action={<RefreshButton />}>
          Check your connection, then try again.
        </Alert>
      </div>
    );
  }
  if (!p || !isProposalStatus(p.status)) notFound();
  const status: ProposalStatus = p.status;

  const [sectionsRes, eventsRes, commentsRes, deliveriesRes, profilesRes, genRes, failRes, costRes] = await Promise.all([
    db.from("proposal_sections").select("id, key, content, current_version, position, updated_at, locked_at").eq("proposal_id", id).order("position"),
    db.from("proposal_events").select("id, type, status, message, created_at, actor_id").eq("proposal_id", id).order("created_at", { ascending: false }).limit(500),
    db.from("approval_comments").select("id, body, created_at, author_id").eq("proposal_id", id).order("created_at", { ascending: false }),
    db.from("deliveries").select("status, created_at").eq("proposal_id", id).order("created_at", { ascending: false }).limit(1),
    db.from("profiles").select("id, full_name, role"),
    db.from("proposal_events").select("detail, created_at").eq("proposal_id", id).eq("type", "generation_succeeded").order("created_at", { ascending: false }).limit(1),
    // The last generation failure's code: a save failure can be recovered from Claude's kept answer (A19).
    db.from("proposal_events").select("detail").eq("proposal_id", id).eq("type", "generation_failed").order("created_at", { ascending: false }).limit(1),
    // A11: what Claude has cost for this proposal (every attempt, failed ones included).
    db.from("ai_calls").select("cost_usd").eq("proposal_id", id),
  ]);
  const aiCost = costRes.error ? null : { calls: costRes.data?.length ?? 0, usd: (costRes.data ?? []).reduce((s, c) => s + (Number(c.cost_usd) || 0), 0) };
  const lastFailureCode = (failRes.data?.[0]?.detail as { code?: string } | undefined)?.code;
  const recoverable = status === "generation_failed" && (lastFailureCode === "save_failed" || lastFailureCode === "status_update_failed");

  // Without the sections the page would look like an empty draft, which is wrong: say so instead (row 5).
  if (sectionsRes.error) {
    return (
      <div className="mx-auto max-w-[740px] px-4 py-10">
        <Alert title="The proposal text could not load." action={<RefreshButton />}>
          Nothing was changed. Check your connection, then reload. If it keeps failing, an admin can check the Health page.
        </Alert>
      </div>
    );
  }
  const sections = (sectionsRes.data ?? []).filter((s) => (SECTION_KEYS as readonly string[]).includes(s.key));
  const sectionIds = sections.map((s) => s.id);
  const versionsRes = sectionIds.length
    ? await db.from("section_versions").select("section_id, version, source, created_at, content, created_by, instruction").in("section_id", sectionIds).order("version", { ascending: false })
    : { data: [] as { section_id: string; version: number; source: string; created_at: string; content: string; created_by: string; instruction: string | null }[] };
  const versions = versionsRes.data ?? [];
  // Each other read can fail on its own; the page names what is missing instead of showing it as empty (row 5).
  const missingParts = [
    eventsRes.error || genRes.error || failRes.error ? "the activity log" : null,
    commentsRes.error ? "the approver's comments" : null,
    deliveriesRes.error ? "the delivery record" : null,
    "error" in versionsRes && versionsRes.error ? "the section history" : null,
    profilesRes.error ? "people's names" : null,
  ].filter((x): x is string => x !== null);
  // The fact check (A6): worked out from the current text on every load, so it is never stale.
  let factContext: FactContext | null = null;
  try {
    factContext = sections.length ? await loadFactContext(db, id, p.intake as Record<string, unknown>) : null;
  } catch {
    factContext = null;
  }
  const factFailed = sections.length > 0 && factContext === null;
  const attached = factContext?.materials ?? [];
  const sectionFlags = factContext ? flagsFor(sections, factContext.allowed) : [];
  // If the check could not run, count one flag so submit and approve stay blocked (fail closed).
  const openFlags = factFailed ? 1 : countFlags(sectionFlags);
  const flagsBySection = new Map(sectionFlags.map((f) => [f.sectionId, f.flags.length]));

  const latestSource = new Map<string, string>();
  for (const v of versions) if (!latestSource.has(v.section_id)) latestSource.set(v.section_id, v.source);

  const timeZone = await viewerTimeZone();
  await io();
  const now = new Date();

  const people = new Map((profilesRes.data ?? []).map((r) => [r.id as string, { name: r.full_name as string, role: (r.role === "approver" ? "approver" : "salesperson") as "approver" | "salesperson" }]));
  const nameOf = (uid: string | null | undefined) => (uid ? people.get(uid)?.name : undefined);
  const roleOf = (uid: string | null | undefined) => (uid ? people.get(uid)?.role : undefined);
  const actor = { id: user.id, role: user.role };
  const facts = { status, createdBy: p.created_by as string };
  const isOwner = user.id === p.created_by;
  const isApprover = user.role === "approver";
  const totalGaps = sections.reduce((n, s) => n + findNeedsInput(s.content).length, 0);
  const comments = commentsRes.data ?? [];
  const events = eventsRes.data ?? [];
  /** Price consistency: logged at creation when the notes named a price the pricing field did not. */
  const priceNote = events.find((e) => e.type === "price_mismatch")?.message ?? null;
  const lastComment = comments[0] ?? null;
  const lastSubmittedAt = events.find((e) => e.type === "submitted")?.created_at ?? null;
  const changesRequested = status === "in_review" && Boolean(lastComment) && (!lastSubmittedAt || lastComment!.created_at > lastSubmittedAt);
  // A leftover "sending" delivery (an attempt that stopped part-way) needs the same "check the Sent folder" step.
  const uncertain = status !== "sending" && (deliveriesRes.data?.[0]?.status === "uncertain" || deliveriesRes.data?.[0]?.status === "sending");
  const editBlocked = canEdit(actor, facts);
  const reviseBlocked = canRegenerate(actor, facts);
  const isLocked = (at: string | null) => Boolean(at) && now.getTime() - Date.parse(String(at)) < LOCK_WINDOW_MS;
  const anyLocked = sections.some((s) => isLocked(s.locked_at));

  // "Changed since your comment" (real data: section versions saved after the latest change request).
  const showChanged = showChangesSince(status, Boolean(lastComment));
  const changes = changesSince(
    sections.map((s) => ({ id: s.id, currentVersion: s.current_version })),
    versions,
    showChanged ? (lastComment?.created_at ?? null) : null,
  );
  const changedCount = [...changes.values()].filter((c) => c.changed).length;
  const changedLabel = isApprover && !isOwner ? "Changed since your comment" : "Changed since the comment";

  const byKey = new Map(sections.map((s) => [s.key as SectionKey, s]));
  const views: SectionView[] = [];
  const contents: ContentsItem[] = [];
  for (const block of DOCUMENT_LAYOUT) {
    block.parts.forEach((part, i) => {
      const s = byKey.get(part.key);
      if (!s) return;
      const change = changes.get(s.id) ?? { changed: false, previous: null };
      const gapCount = findNeedsInput(s.content).length;
      const grouped = block.parts.length > 1;
      views.push({
        id: s.id,
        key: s.key,
        label: grouped ? (part.subheading ?? SECTION_LABELS[part.key]) : block.title,
        number: i === 0 ? block.number : null,
        groupTitle: grouped && i === 0 ? block.title : null,
        content: s.content,
        version: s.current_version,
        source: latestSource.get(s.id) ?? null,
        gapCount,
        flagCount: flagsBySection.get(s.id) ?? 0,
        changed: change.changed,
        locked: isLocked(s.locked_at),
        history: versions
          .filter((v) => v.section_id === s.id)
          .slice(0, 40)
          .map((v) => ({
            version: v.version,
            source: v.source,
            note: v.instruction,
            by: nameOf(v.created_by) ?? "Former user",
            when: relativeTime(v.created_at, now, timeZone),
            content: v.content,
          })),
        changedUnits: change.changed ? changedUnitDetails(change.previous ?? "", s.content) : [],
      });
      if (grouped && i === 0) contents.push({ key: `group-${block.number}`, label: block.title, number: block.number, sub: false, mark: null });
      contents.push({
        key: s.key,
        label: grouped ? (part.subheading ?? SECTION_LABELS[part.key]) : block.title,
        number: grouped ? null : block.number,
        sub: grouped,
        mark: gapCount > 0 || flagsBySection.has(s.id) ? "gap" : change.changed ? "changed" : null,
      });
    });
  }
  // The group heading itself is not a link target; point it at its first part.
  for (const c of contents) if (c.key.startsWith("group-")) c.key = views.find((v) => v.groupTitle === c.label)?.key ?? c.key;

  // Claude's own notes from the last generation (warnings and questions, some with no marker in the text).
  const genDetail = (genRes.data?.[0]?.detail ?? {}) as { notes?: unknown; gaps?: unknown; used_supporting_material?: unknown };
  // R4 / E8: what Claude says it took from the pasted supporting material, so the salesperson can check it.
  const usedMaterial = (Array.isArray(genDetail.used_supporting_material) ? genDetail.used_supporting_material : [])
    .filter((n): n is string => typeof n === "string" && n.trim() !== "")
    .slice(0, 20);
  const rawNotes = Array.isArray(genDetail.notes) ? genDetail.notes : Array.isArray(genDetail.gaps) ? genDetail.gaps : [];
  // Notes about a gap that has since been answered are dropped, so the list only shows what is still open.
  const notes = openNotes(
    rawNotes.filter((n): n is string => typeof n === "string").slice(0, 20),
    versions.map((v) => v.content),
    sections.map((s) => s.content as string),
    gapMarkers,
  );
  const showNotes = notes.length > 0 && status !== "sent" && status !== "sending";

  const approved = (status === "approved" || status === "sent" || status === "sending" || status === "send_failed") && p.approved_at;
  const stamp = Boolean(approved) && now.getTime() - new Date(p.approved_at!).getTime() < STAMP_WINDOW_MS;
  const ownerRole = roleOf(p.created_by);

  const reasons = {
    generate: canGenerate(actor, facts),
    submit: canSubmit(actor, facts, totalGaps, changesRequested && changesUnanswered(lastComment?.created_at, versions.map((v) => String(v.created_at))), openFlags),
    approve: canApprove(actor, facts, openFlags),
    requestChanges: canRequestChanges(actor, facts),
    // Fails closed: without the delivery record the page cannot tell whether this version was already emailed.
    send: deliveriesRes.error ? "The delivery record could not load, so Send is off. Reload the page." : canSend(actor, facts),
  };
  const mainReason =
    status === "draft" || status === "generation_failed" ? reasons.generate
    : status === "in_review" && isOwner ? reasons.submit
    : status === "approved" || status === "send_failed" ? (isOwner || isApprover ? reasons.send : null)
    : null;
  const note = nextStepNote({ role: user.role, isOwner, status, gaps: totalGaps, changesRequested, blockedReason: mainReason });

  const progress = milestones({
    status,
    createdAt: p.created_at,
    firstGeneratedAt: genRes.data?.[0]?.created_at ?? null,
    lastSubmittedAt,
    lastChangesAt: events.find((e) => e.type === "changes_requested")?.created_at ?? null,
    approvedAt: p.approved_at,
    sentAt: p.sent_at,
  });

  const live = status === "generating" || status === "sending" || anyLocked;
  const clientHref = status === "sent" && p.share_token ? `/p/${p.share_token}` : null;

  return (
    <main className="min-h-full">
      <Suspense fallback={null}>
        <FlashToast messages={NOTICES} />
      </Suspense>
      {live && <AutoRefresh />}
      {missingParts.length > 0 && (
        <div className="px-4 pt-3 sm:px-7">
          <Alert tone="attention" title="Part of this page could not load." action={<RefreshButton />}>
            Missing: {missingParts.join(", ")}. What is shown is correct, but incomplete. Reload the page.
          </Alert>
        </div>
      )}

      {/* Top bar: where you are, the status, the contents, who you are, and the one action that matters. */}
      <div className="sticky top-[calc(3.5rem+var(--banner-h,0px))] z-20 flex flex-wrap items-center gap-x-3.5 gap-y-2 border-b border-line bg-[#FAFAF8]/95 px-4 py-2.5 backdrop-blur sm:px-7 md:top-[var(--banner-h,0px)]">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-faint">
          <Link href="/proposals" className="hover:text-ink">
            Proposals
          </Link>
          <ChevronRightIcon aria-hidden="true" className="shrink-0" />
          <span aria-current="page" className="truncate font-semibold text-ink">
            {p.company_name}
          </span>
        </nav>
        <StatusChip status={status} changesRequested={changesRequested} uncertain={uncertain} />
        {/* A23 / E44: did the client open it? Team members' own visits are never counted. */}
        {status === "sent" && (
          <Chip tone={p.first_viewed_at ? "success" : "neutral"}>
            {p.first_viewed_at
              ? `Viewed ${relativeTime(p.first_viewed_at, now, timeZone).toLowerCase()}${p.view_count > 1 ? ` · ${p.view_count} views` : ""}`
              : "Not opened yet"}
          </Chip>
        )}
        <ContentsMenu items={contents} />
        <span className="ml-auto hidden text-[13px] whitespace-nowrap text-faint lg:inline">
          {roleVerb({ role: user.role, isOwner, status })} <b className="font-semibold text-ink">{user.fullName}</b>
          <RoleTag className="ml-1.5 align-[1px]">{ROLE_WORD[user.role]}</RoleTag>
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2 lg:ml-0">
          {sections.length > 0 && (
            <PreviewButton
              clientName={p.client_name}
              companyName={p.company_name}
              salespersonName={p.salesperson_name}
              dateLabel={formatCallDate(p.date_of_call)}
              gaps={totalGaps}
              sections={DOCUMENT_LAYOUT.map((block) => ({
                number: block.number,
                title: block.title,
                parts: block.parts.map((part) => ({ key: part.key, subheading: part.subheading ?? null, text: (byKey.get(part.key as SectionKey)?.content as string | undefined) ?? "" })),
              }))}
            />
          )}
          <ActionsPanel
            proposalId={id}
            status={status}
            isOwner={isOwner}
            isApprover={isApprover}
            reasons={reasons}
            reasonId={NEXT_STEP_ID}
            clientHref={clientHref}
            reviewedFingerprint={contentFingerprint(sections)}
            recoverable={recoverable}
            send={{
              to: p.client_email,
              subject: clientEmailSubject({ clientName: p.client_name, companyName: p.company_name, salespersonName: p.salesperson_name, proposalLink: "" }),
              linkPreview: "A private link to the client page, created when you send",
              pdfName: pdfFilename(p.company_name),
              uncertain,
              testInbox: mailSettings().override,
            }}
          />
        </div>
      </div>

      <div className="grid justify-center gap-9 px-4 pt-8 pb-24 sm:px-7 xl:grid-cols-[minmax(0,740px)_var(--rail-w)] min-[1760px]:grid-cols-[minmax(0,1fr)_minmax(0,740px)_minmax(0,1fr)]">
        <div className="flex w-full max-w-[740px] min-w-0 flex-col gap-4 min-[1760px]:col-start-2">
          {p.last_error && (status === "generation_failed" || status === "send_failed") && (
            <Alert title={status === "generation_failed" ? "The draft could not be generated." : uncertain ? "The email may have gone out." : "The proposal was not sent."}>{p.last_error}</Alert>
          )}
          {changesRequested && lastComment && !(isApprover && !isOwner) && (
            <Alert tone="attention" title={`${nameOf(lastComment.author_id) ?? "An approver"} (Approver) asked for changes, ${relativeTime(lastComment.created_at, now, timeZone).toLowerCase()}`}>
              “{lastComment.body}”
            </Alert>
          )}

          <article aria-label={`Proposal for ${p.company_name}`} className="animate-fade-in overflow-hidden rounded-doc border border-line bg-paper shadow-doc">
            <header className="relative flow-root border-b border-line px-6 pt-12 pb-9 sm:px-16 sm:pt-14">
              {approved && (
                <ApprovalSeal
                  date={fmtDate(p.approved_at)}
                  by={nameOf(p.approved_by) ?? "Koya Talent"}
                  stamp={stamp}
                  className="float-right -mt-4 -mr-2 mb-3 ml-6 size-24 sm:-mt-6 sm:-mr-8 sm:size-28"
                />
              )}
              <p className="text-[11px] font-bold tracking-[0.16em] text-primary">KOYA TALENT</p>
              <p className="mt-10 text-[13px] text-faint">Proposal for</p>
              <h1 className="mt-1 pr-24 font-serif text-[36px] leading-[1.05] font-medium tracking-[-0.015em] text-ink sm:pr-32 sm:text-[44px]">{p.client_name}</h1>
              <p className="mt-1 font-serif text-xl text-soft">{p.company_name}</p>
              <dl className="mt-7 flex flex-wrap gap-x-7 gap-y-3 text-[13px] text-faint">
                <div>
                  <dt>Prepared by</dt>
                  <dd className="text-[13.5px] font-semibold text-ink">
                    {p.salesperson_name}
                    {ownerRole ? `, ${ROLE_WORD[ownerRole]}` : ""}
                  </dd>
                </div>
                <div>
                  <dt>Discovery call</dt>
                  <dd className="text-[13.5px] font-semibold text-ink">{formatCallDate(p.date_of_call)}</dd>
                </div>
                <div>
                  <dt>Client email</dt>
                  <dd className="text-[13.5px] font-semibold break-all text-ink">{p.client_email}</dd>
                </div>
                <div>
                  <dt>{status === "sent" ? "Link open until" : "Valid for"}</dt>
                  <dd className="text-[13.5px] font-semibold text-ink">{status === "sent" && p.expires_at ? fmtDate(p.expires_at) : "30 days from sending"}</dd>
                </div>
              </dl>
            </header>

            {/* Side-panel finding: when Edit and Revise are hidden, say why instead of leaving it to guesswork. */}
            {views.length > 0 && status !== "sent" && (editBlocked !== null || reviseBlocked !== null) && (
              <p role="note" className="mx-6 mt-4 rounded-control border border-line bg-page px-3 py-2 text-[13px] text-soft sm:mx-16">
                {editBlocked !== null ? `Editing and Revise with Claude are off: ${editBlocked}` : `Revise with Claude is off: ${reviseBlocked}`}
              </p>
            )}

            {views.length > 0 ? (
              <>
                {views.map((s) => (
                  <SectionCard
                    key={s.id}
                    proposalId={id}
                    section={s}
                    canEdit={editBlocked === null}
                    canRevise={reviseBlocked === null}
                    reviseSuggestion={changesRequested && lastComment ? lastComment.body : null}
                    changedLabel={changedLabel}
                  />
                ))}
                <footer className="border-t border-line px-6 py-8 font-serif text-[17px] text-soft sm:px-16">
                  <p>Warm regards,</p>
                  <p className="mt-3 font-semibold text-ink">{p.salesperson_name}</p>
                  <p>Koya Talent</p>
                </footer>
              </>
            ) : status === "generating" ? (
              <GeneratingBody since={p.status_changed_at} />
            ) : (
              <div className="px-6 py-14 text-center sm:px-16">
                <p className="font-serif text-2xl text-ink">{status === "generation_failed" ? "No draft yet" : "Ready to draft"}</p>
                <p className="mx-auto mt-2 max-w-sm text-soft">
                  {status === "generation_failed"
                    ? "Nothing was lost: the intake is saved. Retry generation from the top bar."
                    : "Generate the draft from the top bar. Claude writes the seven sections from the intake, and marks anything missing for you to fill."}
                </p>
              </div>
            )}
          </article>
        </div>

        <aside aria-label="Review, progress and activity" className="flex w-full max-w-[740px] animate-fade-in flex-col text-[15px] leading-relaxed text-ink [animation-delay:100ms] xl:sticky xl:top-20 xl:max-w-none xl:self-start min-[1760px]:max-w-[var(--rail-w)]">
          <RailBlock title="Next step">
            <p id={NEXT_STEP_ID} className="text-ink">
              {note}
            </p>
            {status === "sent" && (
              <p className="mt-2 text-ink">
                {p.first_viewed_at
                  ? `The client opened it ${relativeTime(p.first_viewed_at, now, timeZone).toLowerCase()} (${p.view_count} ${p.view_count === 1 ? "view" : "views"}). Your own visits are not counted.`
                  : "The client has not opened it yet. Your own visits are not counted."}
              </p>
            )}
            {totalGaps > 0 && editBlocked === null && (status === "in_review" || status === "pending_approval") ? (
              <GapAnswers
                proposalId={id}
                gaps={views.flatMap((v) =>
                  gapMarkers(v.content).map((g) => ({ sectionId: v.id, sectionKey: v.key, sectionLabel: v.label, version: v.version, raw: g.raw, what: g.what, index: g.index })),
                )}
              />
            ) : totalGaps > 0 && status === "in_review" && (
              <ul className="mt-2.5 flex flex-col">
                {views
                  .filter((v) => v.gapCount > 0)
                  .map((v) => (
                    <li key={v.key}>
                      <a href={`#${v.key}`} className="flex items-center gap-2 py-1 font-medium text-ink hover:underline">
                        <span aria-hidden="true" className="size-1.5 rounded-full bg-sun" />
                        {v.label}
                        <span className="text-soft">
                          {v.gapCount} {v.gapCount === 1 ? "gap" : "gaps"}
                        </span>
                      </a>
                    </li>
                  ))}
              </ul>
            )}
          </RailBlock>

          {showChanged && lastComment && changedCount > 0 && (
            <RailBlock title={isApprover && !isOwner ? "Your review" : "Changes made"}>
              <p className="text-ink">
                {status === "pending_approval" ? (
                  <>
                    <b className="font-semibold text-ink">{nameOf(p.created_by) ?? p.salesperson_name}</b> ({ROLE_WORD[ownerRole ?? "salesperson"]}) resubmitted this{" "}
                    {relativeTime(p.status_changed_at, now, timeZone).toLowerCase()}, after {isApprover && !isOwner ? "your" : "the"} comment.
                  </>
                ) : (
                  <>Since the comment:</>
                )}{" "}
                {changedCount} {changedCount === 1 ? "section" : "sections"} changed. {totalGaps === 0 ? "No gaps remain." : ""}
              </p>
              <ul className="mt-2.5 flex flex-col">
                {views
                  .filter((v) => v.changed)
                  .map((v) => (
                    <li key={v.key}>
                      <a href={`#${v.key}`} className="flex items-center gap-2 py-1 font-medium text-ink hover:underline">
                        <span aria-hidden="true" className="size-1.5 rounded-full bg-sun" />
                        {v.label}
                      </a>
                    </li>
                  ))}
              </ul>
            </RailBlock>
          )}

          {status === "sent" && (
            <RailBlock title="Client link">
              <ClientLink
                proposalId={id}
                state={p.share_revoked ? "revoked" : p.expires_at && Date.parse(p.expires_at) <= now.getTime() ? "expired" : "active"}
                until={p.expires_at ? fmtDate(p.expires_at) : null}
                canManage={canManageLink(actor, facts)}
              />
            </RailBlock>
          )}

          <RailBlock title="Progress">
            <ol className="flex flex-col">
              {progress.map((m) => (
                <li key={m.label} className={cn("grid grid-cols-[16px_1fr_auto] items-center gap-2.5 py-1", m.state === "todo" ? "text-soft" : "text-ink", m.state === "now" && "font-semibold")}>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-[9px] justify-self-center rounded-full border-[1.5px]",
                      m.state === "done" && "border-primary bg-primary",
                      m.state === "now" && "border-sun bg-sun",
                      m.state === "failed" && "border-bad-ink bg-bad-ink",
                      m.state === "todo" && "border-line-strong",
                    )}
                  />
                  <span>
                    {m.label}
                    <span className="sr-only">
                      {" "}
                      ({m.state === "now" ? "current step" : m.state === "failed" ? "failed" : m.state === "done" ? "done" : "not yet"})
                    </span>
                  </span>
                  {m.at ? (
                    <time dateTime={m.at} className="tabular text-[13px] font-normal text-soft">
                      {relativeTime(m.at, now, timeZone)}
                    </time>
                  ) : m.state === "now" ? (
                    <span className="text-[13px] font-normal text-soft">Up next</span>
                  ) : (
                    <span />
                  )}
                </li>
              ))}
            </ol>
          </RailBlock>

          {views.length > 0 && status !== "sent" && status !== "sending" && (
            <RailBlock title={openFlags > 0 && !factFailed ? `Fact check · ${openFlags} to resolve` : "Fact check"}>
              <FactCheckPanel
                proposalId={id}
                failed={factFailed}
                canDismiss={canDismissFlag(actor, facts)}
                flags={sectionFlags.flatMap((sf) =>
                  sf.flags.map((f) => ({
                    sectionId: sf.sectionId,
                    sectionKey: sf.key,
                    sectionLabel: views.find((v) => v.id === sf.sectionId)?.label ?? SECTION_LABELS[sf.key as SectionKey],
                    value: f.value,
                    reason: f.reason,
                  })),
                )}
                checked={stillPresent(factContext?.dismissed ?? [], sections as { id: string; content: string }[]).map((d) => ({
                  id: d.id,
                  value: d.flagged_value,
                  sectionLabel: views.find((v) => v.id === d.section_id)?.label ?? "a section",
                  by: nameOf(d.dismissed_by) ?? "Former user",
                  reason: d.dismiss_reason,
                  when: relativeTime(d.dismissed_at, now, timeZone),
                }))}
              />
              {priceNote && (
                <p className="mt-3 rounded-control border border-sun/40 bg-sun-tint px-3 py-2 text-[14px] text-sun-ink">
                  <b className="font-semibold">Price check:</b> {priceNote}
                </p>
              )}
            </RailBlock>
          )}

          {comments.length > 0 && (
            <RailBlock title="Comments">
              <ol className="flex flex-col gap-3">
                {comments.map((c) => {
                  const author = people.get(c.author_id);
                  return (
                    // A soft lilac card, so reviewers' comments stand apart from the rest of the panel (Mo, 31 Dec).
                    <li key={c.id} className="rounded-stat border border-v-lilac-ink/15 bg-v-lilac px-3.5 py-3">
                      <div className="flex items-center gap-2 text-[14px]">
                        <Initials name={author?.name ?? "?"} role={author?.role} size="sm" />
                        <b className="font-semibold text-ink">{author?.name ?? "Former user"}</b>
                        <span className="text-[13px] text-soft">
                          {author ? ROLE_WORD[author.role] : ""} · {relativeTime(c.created_at, now, timeZone)}
                        </span>
                      </div>
                      <p className="mt-1.5 ml-8 whitespace-pre-line text-ink">{c.body}</p>
                    </li>
                  );
                })}
              </ol>
            </RailBlock>
          )}

          {/* Shown in every status, sent included: a record of what Claude was given (side-panel finding 3.2). */}
          {(usedMaterial.length > 0 || attached.length > 0) && (
            <RailBlock title="Used from your supporting notes">
              {attached.length > 0 && (
                <p className="mb-2 text-[14px] text-soft">
                  Claude had:{" "}
                  {attached
                    .map((m) => (m.kind === "file" ? `${m.filename ?? "an uploaded document"} (${m.chars.toLocaleString("en-GB")} characters)` : `your pasted notes (${m.chars.toLocaleString("en-GB")} characters)`))
                    .join(", ")}
                  .
                </p>
              )}
              {usedMaterial.length > 0 ? (
                <>
                  <p className="mb-2 text-[14px] text-soft">What Claude says it took from them. Check each point is right.</p>
                  <ul className="flex list-disc flex-col gap-2 pl-5 font-medium text-ink">
                    {usedMaterial.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="text-ink">
                  Claude did not report taking anything directly from them. Facts already in the intake (including fields you filled from a document) count as intake, so this is expected after Fill from document.
                </p>
              )}
            </RailBlock>
          )}

          {showNotes && (
            <RailBlock title="Notes from Claude">
              <p className="mb-2 text-[14px] text-soft">Things to check before you submit. They are not part of the proposal.</p>
              <ul className="flex list-disc flex-col gap-2 pl-5 font-medium text-ink">
                {notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </RailBlock>
          )}

          {aiCost && aiCost.calls > 0 && (
            <p className="-mt-2 mb-[22px] text-[14px] text-soft">
              Claude cost for this proposal: <b className="font-semibold text-ink">{usd(aiCost.usd)}</b> over {aiCost.calls} {aiCost.calls === 1 ? "call" : "calls"}.
            </p>
          )}

          <RailBlock title="Activity" last>
            {events.length === 0 ? (
              <p className="text-ink">Nothing logged yet.</p>
            ) : (
              <ActivityList events={events.slice(0, 8)} now={now} timeZone={timeZone} nameOf={nameOf} />
            )}
            {events.length > 8 && (
              <ActivityAll count={events.length}>
                <ActivityList events={events} now={now} timeZone={timeZone} nameOf={nameOf} />
              </ActivityAll>
            )}
          </RailBlock>
        </aside>
      </div>
    </main>
  );
}

function RailBlock({ title, children, last = false }: { title: string; children: React.ReactNode; last?: boolean }) {
  return (
    <section className={cn("pb-[22px]", !last && "mb-[22px] border-b border-line")}>
      <h2 className="mb-3 text-[13px] font-bold tracking-[0.06em] text-primary uppercase">{title}</h2>
      {children}
    </section>
  );
}

type EventRow = { id: string; type: string; status: string; message: string; created_at: string; actor_id: string | null };

function ActivityList({ events, now, timeZone, nameOf }: { events: EventRow[]; now: Date; timeZone: string; nameOf: (id: string | null | undefined) => string | undefined }) {
  return (
    <ol className="flex flex-col gap-1">
      {events.map((e) => (
        <li key={e.id} className="flex items-start gap-3 py-[5px]">
          {/* Green: a step that worked. Blue: a step starting or a note. Red: a failure (Mo, 31 Dec). */}
          <span
            aria-hidden="true"
            className={cn(
              "mt-[7px] size-2.5 shrink-0 rounded-full ring-[3px]",
              e.status === "error" ? "bg-bad-ink ring-bad" : e.status === "success" ? "bg-dot-ok ring-mint" : "bg-dot-info ring-blue-tint",
            )}
          />
          <div className="min-w-0 flex-1">
            <p className={cn("text-ink", e.status === "error" && "text-bad-ink")}>
              {e.status === "error" && <span className="sr-only">Error: </span>}
              {e.message}
            </p>
            <p className="text-[13px] text-soft">
              <time dateTime={e.created_at} title={new Date(e.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone })}>
                {relativeTime(e.created_at, now, timeZone)}
              </time>
              {e.actor_id && nameOf(e.actor_id) ? ` · ${nameOf(e.actor_id)}` : ""}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** While Claude writes: the seven headings as skeleton lines, with honest elapsed seconds (no fake per-section progress). */
function GeneratingBody({ since }: { since: string }) {
  return (
    <div role="status" aria-live="polite" className="px-6 py-10 sm:px-16">
      <p className="text-[13px] font-semibold text-primary">
        <span aria-hidden="true" className="mr-2 inline-block size-[7px] animate-pulse-dot rounded-full bg-primary align-middle" />
        Claude is writing the draft · <SinceSeconds since={since} />
      </p>
      <p className="mt-1 text-[13px] text-faint">Usually under a minute. This page updates by itself; you can leave and come back.</p>
      <div className="mt-8 flex flex-col gap-9" aria-hidden="true">
        {DOCUMENT_LAYOUT.map((s) => (
          <div key={s.number} className="flex flex-col gap-2.5">
            <span className="text-[12px] font-semibold text-faint">{s.number}</span>
            <span className="font-serif text-[22px] text-line-strong">{s.title}</span>
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-11/12" />
            <Skeleton className="h-3.5 w-3/5" />
          </div>
        ))}
      </div>
    </div>
  );
}
