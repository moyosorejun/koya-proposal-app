"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MarkdownView } from "@/components/proposal/markdown-view";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Field } from "@/components/ui/field";
import { PencilIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { DRAFT_PREFIX } from "@/lib/intake-steps";
import { editState, keepMine as keepMineBase, startFromTheirs, type EditBase } from "@/lib/proposal/edit-guard";
import type { UnitChange } from "@/lib/proposal/editor-view";
import { editSectionAction } from "../actions";
import { HistoryButton, type VersionView } from "./history-button";
import { ReviseButton } from "./revise-button";
import { useToastAction } from "./use-action-toast";

export type SectionView = {
  id: string;
  key: string;
  label: string;
  /** Template number (1 to 6) when this section starts a numbered heading; null for the second part of "Proposed Solution". */
  number: number | null;
  /** "Proposed Solution": printed above the first of its two parts. */
  groupTitle: string | null;
  content: string;
  version: number;
  source: string | null;
  gapCount: number;
  /** Fact-check flags open in this section (A6). */
  flagCount: number;
  /** Changed since the approver's last comment (only while that comment is the open question). */
  changed: boolean;
  /** The paragraphs and list items that changed, to highlight. */
  changedUnits: UnitChange[];
  /** Claude is revising this section right now (another tab or person). */
  locked: boolean;
  /** Every saved version, newest first (A7). */
  history: VersionView[];
};

const SOURCE_LABEL: Record<string, string> = { ai_generate: "Claude", ai_regenerate: "Claude", human_edit: "Edited", restore: "Restored" };

/** One section of the proposal, set in the document. Hover (or focus) shows Edit; editing happens in place. */
export function SectionCard({
  proposalId,
  section,
  canEdit,
  canRevise,
  reviseSuggestion,
  changedLabel,
}: {
  proposalId: string;
  section: SectionView;
  /** False hides the Edit tool; the rail explains why (it is never a dead button). */
  canEdit: boolean;
  /** Revise with Claude is allowed (not while waiting for approval, sending or sent). */
  canRevise: boolean;
  reviseSuggestion: string | null;
  changedLabel: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(section.content);
  // The version (and its text) this edit started from. The save is checked against THIS version, never
  // the one the page shows now: the page refreshes after any action, and a refreshed version number
  // under the old text once let a second Save overwrite a colleague's newer edit (E20, side-panel 12.1).
  const [base, setBase] = useState<EditBase>({ version: section.version, content: section.content });
  const [showTheirs, setShowTheirs] = useState(false);
  const [copied, setCopied] = useState(false);
  // E36: unsaved text is kept in this tab while the box is open, so a session that ends mid-edit
  // (sign in again, come back) does not lose it. Same prefix as the intake drafts, so sign-out clears it.
  const backupKey = `${DRAFT_PREFIX}edit:${section.id}`;
  const [backup, setBackup] = useState<{ draft: string; version: number; at: number } | null>(null);
  const dropBackup = useCallback(() => {
    try {
      sessionStorage.removeItem(backupKey);
    } catch {
      // Storage blocked: nothing was kept.
    }
  }, [backupKey]);
  const close = useCallback(() => {
    setEditing(false);
    dropBackup();
  }, [dropBackup]);
  const [state, action, pending] = useToastAction(editSectionAction, close);
  const formRef = useRef<HTMLFormElement>(null);
  const headingId = `section-${section.key}`;
  const guard = editState(base, section, draft);
  const dirty = editing && guard.dirty;
  /** Someone saved a newer version while this edit was open: saving is paused until the person chooses. */
  const stale = editing && guard.stale;
  const changed = useMemo(() => new Map(section.changedUnits.map((u) => [u.text, u.words])), [section.changedUnits]);

  useEffect(() => {
    if (!editing) return;
    try {
      if (draft !== base.content) sessionStorage.setItem(backupKey, JSON.stringify({ draft, version: base.version, at: Date.now() }));
      else sessionStorage.removeItem(backupKey);
    } catch {
      // Storage blocked or full: the text is still in the box.
    }
  }, [editing, draft, base, backupKey]);

  // Unsaved text is never lost silently: closing the tab while editing asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const startEditing = () => {
    let kept: { draft: string; version: number; at: number } | null = null;
    try {
      const raw = sessionStorage.getItem(backupKey);
      const parsed = raw ? (JSON.parse(raw) as { draft?: unknown; version?: unknown; at?: unknown }) : null;
      if (parsed && typeof parsed.draft === "string" && typeof parsed.version === "number" && typeof parsed.at === "number" && parsed.draft !== section.content) {
        kept = { draft: parsed.draft, version: parsed.version, at: parsed.at };
      }
    } catch {
      kept = null;
    }
    setBackup(kept);
    setDraft(section.content);
    setBase({ version: section.version, content: section.content });
    setShowTheirs(false);
    setCopied(false);
    setEditing(true);
  };
  /** Start again from the newer version (the person's own text is replaced, after a warning). */
  const takeTheirs = () => {
    if (dirty && !window.confirm("Replace your text with the newer version? Copy your text first if you want to keep it.")) return;
    setDraft(section.content);
    setBase(startFromTheirs(section));
    setShowTheirs(false);
  };
  /** Keep this text and save it over the newer version, knowingly. History keeps theirs. */
  const keepMine = () => {
    if (!window.confirm(`Save your text over version ${section.version}? Their version stays in History, so it can be restored.`)) return;
    setBase((b) => keepMineBase(b, section));
    setShowTheirs(false);
  };
  const copyMine = async () => {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
    } catch {
      setCopied(false);
      window.alert("Copying was blocked by the browser. Select the text in the box and copy it by hand.");
    }
  };
  const cancel = () => {
    if (dirty && !window.confirm("Discard your changes to this section?")) return;
    setEditing(false);
    dropBackup();
  };
  const rows = Math.min(24, Math.max(8, section.content.split("\n").length + 2));
  const Heading = section.number === null && !section.groupTitle ? "h3" : section.groupTitle ? "h3" : "h2";

  return (
    <section id={section.key} aria-labelledby={headingId} className="doc-section relative scroll-mt-24 border-t border-line px-6 py-8 first:border-t-0 sm:px-16">
      {!editing && !section.locked && (
        <div className="doc-tools absolute top-6 right-4 flex gap-1 sm:right-6">
          {section.history.length > 0 && (
            <HistoryButton
              proposalId={proposalId}
              sectionId={section.id}
              label={section.label}
              currentVersion={section.version}
              versions={section.history}
              canRestore={canEdit}
            />
          )}
          {canEdit && canRevise && <ReviseButton proposalId={proposalId} sectionId={section.id} label={section.label} suggestion={reviseSuggestion} />}
          {canEdit && (
            <Button variant="ghost" size="sm" onClick={startEditing} aria-label={`Edit ${section.label}`}>
              <PencilIcon /> Edit
            </Button>
          )}
        </div>
      )}

      {section.groupTitle && (
        <>
          <p className="text-[12px] font-semibold text-faint">{section.number}</p>
          <h2 className="mt-1 mb-5 font-serif text-[26px] leading-tight font-medium tracking-[-0.01em] text-ink">{section.groupTitle}</h2>
        </>
      )}

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pr-56 text-[12px] font-semibold text-faint">
        {section.number !== null && !section.groupTitle && <span>{section.number}</span>}
        {section.changed && (
          <>
            {section.number !== null && !section.groupTitle && <span aria-hidden="true">·</span>}
            <span className="text-sun-ink">{changedLabel}</span>
          </>
        )}
        {section.gapCount > 0 && (
          <Chip tone="attention" className="py-0 text-[12px]">
            {section.gapCount} {section.gapCount === 1 ? "gap" : "gaps"}
          </Chip>
        )}
        {section.locked && (
          <Chip tone="attention" className="py-0 text-[12px]">
            <span aria-hidden="true" className="mr-1.5 inline-block size-[6px] animate-pulse-dot rounded-full bg-current align-middle" />
            Claude is revising
          </Chip>
        )}
        {section.flagCount > 0 && (
          <Chip tone="attention" className="py-0 text-[12px]">
            {section.flagCount} to check
          </Chip>
        )}
        <span className="tabular font-medium" title="Version and who wrote it">
          v{section.version}
          {section.source ? ` · ${SOURCE_LABEL[section.source] ?? section.source}` : ""}
        </span>
      </div>
      <Heading
        id={headingId}
        className={cn("mt-1 mb-3 font-serif font-medium tracking-[-0.01em] text-ink", Heading === "h2" ? "text-[26px] leading-tight" : "text-[21px] leading-snug")}
      >
        {section.label}
      </Heading>

      {editing ? (
        <form
          ref={formRef}
          action={action}
          className="flex flex-col gap-3"
          onKeyDown={(e) => {
            // Ctrl/Cmd + Enter saves; Escape cancels (and asks first if there are changes).
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              formRef.current?.requestSubmit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              cancel();
            }
          }}
        >
          <input type="hidden" name="proposalId" value={proposalId} />
          <input type="hidden" name="sectionId" value={section.id} />
          <input type="hidden" name="version" value={guard.versionToSend} />
          {backup && (
            <div role="status" className="flex flex-wrap items-center gap-3 rounded-control border border-primary/20 bg-tint px-3 py-2.5 text-[14px] text-ink">
              <p className="flex-1">
                <b className="font-semibold">You have unsaved text for this section</b> from{" "}
                {new Date(backup.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}, kept in this tab (your session may have ended before it was saved).
                {backup.version !== section.version && ` It was written against v${backup.version}; the section is now v${section.version}, so check it before saving.`}
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setDraft(backup.draft);
                  setBackup(null);
                }}
              >
                Restore it
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setBackup(null);
                  dropBackup();
                }}
              >
                Discard
              </Button>
            </div>
          )}
          {stale && (
            <div role="alert" className="flex flex-col gap-3 rounded-control border border-sun/40 bg-sun-tint p-4 text-[14px] text-ink">
              <p>
                <b className="font-semibold">Someone saved a newer version (v{section.version}) while you were editing.</b> Saving is paused so their change is not overwritten. Your text is still in the box.
              </p>
              {showTheirs && (
                <div className="max-h-72 overflow-auto rounded-control border border-line bg-surface px-4 py-3">
                  <MarkdownView source={section.content} />
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => setShowTheirs((v) => !v)}>
                  {showTheirs ? "Hide their version" : "Show their version"}
                </Button>
                <Button variant="secondary" size="sm" onClick={copyMine}>
                  {copied ? "Copied" : "Copy my text"}
                </Button>
                <Button variant="secondary" size="sm" onClick={takeTheirs}>
                  Start from their version
                </Button>
                <Button variant="secondary" size="sm" onClick={keepMine}>
                  Save mine over theirs
                </Button>
              </div>
            </div>
          )}
          <Field
            multiline
            name="content"
            label={`Edit ${section.label}`}
            hint="Use - for bullet points and **bold**. Replace every [Needs input: ...] marker with the real fact. Ctrl + Enter saves, Esc cancels."
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            limit={20000}
            rows={rows}
            readOnly={pending}
            autoFocus
            className="[&_textarea]:font-mono [&_textarea]:text-[14px] [&_textarea]:leading-relaxed"
          />
          {state.ok === false && !pending && !stale && (
            <p role="alert" className="text-sm font-medium text-bad-ink">
              {state.message} Your text is still here.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" pending={pending} pendingLabel="Saving..." disabled={!dirty || stale}>
              Save
            </Button>
            <Button variant="secondary" onClick={cancel} disabled={pending}>
              Cancel
            </Button>
            {!dirty && <span className="text-[13px] text-faint">No changes yet.</span>}
          </div>
        </form>
      ) : section.content.trim() ? (
        <MarkdownView source={section.content} document changed={section.changed ? changed : undefined} />
      ) : (
        <p className="font-serif text-[17px] text-faint italic">This section is empty.</p>
      )}
    </section>
  );
}
