"use client";

import { useActionState, useCallback, useState } from "react";
import { MarkdownView } from "@/components/proposal/markdown-view";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Field } from "@/components/ui/field";
import { editSectionAction } from "../actions";
import { idle, useActionToast } from "./use-action-toast";

export type SectionView = {
  id: string;
  key: string;
  label: string;
  group: string | null;
  content: string;
  version: number;
  source: string | null;
  gapCount: number;
};

const SOURCE_LABEL: Record<string, string> = { ai_generate: "AI", ai_regenerate: "AI", human_edit: "Edited", restore: "Restored" };

export function SectionCard({ proposalId, section, editBlockedReason }: { proposalId: string; section: SectionView; editBlockedReason: string | null }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(editSectionAction, idle);
  const close = useCallback(() => setEditing(false), []);
  useActionToast(state, close);
  const headingId = `section-${section.key}`;

  return (
    <article id={section.key} aria-labelledby={headingId} className="scroll-mt-6 rounded-panel border border-line bg-surface p-5 shadow-lift sm:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          {section.group && <p className="text-[13px] font-semibold text-faint">{section.group}</p>}
          <h2 id={headingId} className="font-display text-xl font-semibold text-ink">
            {section.label}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {section.gapCount > 0 && (
            <Chip tone="attention">
              {section.gapCount} {section.gapCount === 1 ? "gap" : "gaps"}
            </Chip>
          )}
          <span className="tabular text-[13px] text-faint">
            v{section.version}
            {section.source ? ` · ${SOURCE_LABEL[section.source] ?? section.source}` : ""}
          </span>
        </div>
      </header>

      {editing ? (
        <form action={action} className="flex flex-col gap-3">
          <input type="hidden" name="proposalId" value={proposalId} />
          <input type="hidden" name="sectionId" value={section.id} />
          <input type="hidden" name="version" value={section.version} />
          <Field
            multiline
            name="content"
            label={`Edit ${section.label}`}
            hint="Plain text. Use - for bullet points and **bold**. Replace every [Needs input: ...] marker with the real fact."
            defaultValue={section.content}
            limit={20000}
            rows={10}
            readOnly={pending}
            autoFocus
          />
          {state.ok === false && !pending && <p className="text-sm font-medium text-bad-ink">{state.message}</p>}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" pending={pending} pendingLabel="Saving...">
              Save
            </Button>
            <Button variant="secondary" onClick={() => setEditing(false)} disabled={pending}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <>
          <MarkdownView source={section.content} />
          <div className="mt-5">
            <Button variant="secondary" size="sm" onClick={() => setEditing(true)} disabledReason={editBlockedReason}>
              Edit
            </Button>
          </div>
        </>
      )}
    </article>
  );
}
