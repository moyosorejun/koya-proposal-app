"use client";

import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MarkdownView } from "@/components/proposal/markdown-view";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Field } from "@/components/ui/field";
import { PencilIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import type { UnitChange } from "@/lib/proposal/editor-view";
import { editSectionAction } from "../actions";
import { HistoryButton, type VersionView } from "./history-button";
import { ReviseButton } from "./revise-button";
import { idle, useActionToast } from "./use-action-toast";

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
  const [state, action, pending] = useActionState(editSectionAction, idle);
  const close = useCallback(() => setEditing(false), []);
  useActionToast(state, close);
  const formRef = useRef<HTMLFormElement>(null);
  const headingId = `section-${section.key}`;
  const dirty = editing && draft !== section.content;
  const changed = useMemo(() => new Map(section.changedUnits.map((u) => [u.text, u.words])), [section.changedUnits]);

  // Unsaved text is never lost silently: closing the tab while editing asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const startEditing = () => {
    setDraft(section.content);
    setEditing(true);
  };
  const cancel = () => {
    if (dirty && !window.confirm("Discard your changes to this section?")) return;
    setEditing(false);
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
          <input type="hidden" name="version" value={section.version} />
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
          {state.ok === false && !pending && (
            <p role="alert" className="text-sm font-medium text-bad-ink">
              {state.message} Your text is still here, so you can copy it before reloading.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" pending={pending} pendingLabel="Saving..." disabled={!dirty}>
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
