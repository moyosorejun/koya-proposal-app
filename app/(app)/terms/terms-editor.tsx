"use client";

import { useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { saveTermAction } from "../proposals/actions";
import { useToastAction } from "../proposals/[id]/use-action-toast";

export type TermRow = { id: string; label: string; body: string; position: number; active: boolean; updated_at?: string };

export function TermsEditor({ terms, canEdit }: { terms: TermRow[]; canEdit: boolean }) {
  if (!canEdit) {
    return terms.length === 0 ? (
      <EmptyState title="No standard terms yet">An admin adds them here; they then appear on the intake&rsquo;s Commercials step.</EmptyState>
    ) : (
      <ul className="flex flex-col gap-3">
        {terms.map((t) => (
          <li key={t.id} className="rounded-panel border border-line bg-surface px-5 py-4">
            <p className="font-semibold text-ink">
              {t.label} {!t.active && <span className="text-[12.5px] font-normal text-faint">(switched off)</span>}
            </p>
            <p className="mt-1 text-soft">{t.body}</p>
          </li>
        ))}
        <li className="text-[13px] text-faint">Only an admin can change these.</li>
      </ul>
    );
  }
  const next = Math.min(50, Math.max(0, ...terms.map((t) => t.position)) + 1);
  return (
    <div className="flex flex-col gap-4">
      {/* Keyed by id only, so a save does not remount the form and lose its "Saved" message. */}
      {terms.map((t) => (
        <TermForm key={t.id} term={t} />
      ))}
      <TermForm key="new" term={{ id: "", label: "", body: "", position: next, active: true }} />
    </div>
  );
}

function TermForm({ term }: { term: TermRow }) {
  const isNew = !term.id;
  // Controlled fields: a refused save keeps what the admin typed instead of snapping back to the
  // saved values, so the error sits next to the value that caused it.
  const [label, setLabel] = useState(term.label);
  const [body, setBody] = useState(term.body);
  const [position, setPosition] = useState(String(term.position));
  const [active, setActive] = useState(term.active);
  // What this form started from. The save is checked against `base.updatedAt`, so another admin's
  // newer save is never replaced unseen (side-panel 12.1). While the fields are untouched, a newer
  // saved version simply replaces them.
  const [base, setBase] = useState({ updatedAt: term.updated_at ?? "", label: term.label, body: term.body, position: String(term.position), active: term.active });
  const dirty = label !== base.label || body !== base.body || position !== base.position || active !== base.active;
  const newer = !isNew && (term.updated_at ?? "") !== base.updatedAt;
  const adopt = useCallback(() => {
    setLabel(term.label);
    setBody(term.body);
    setPosition(String(term.position));
    setActive(term.active);
    setBase({ updatedAt: term.updated_at ?? "", label: term.label, body: term.body, position: String(term.position), active: term.active });
  }, [term]);
  if (newer && !dirty) adopt(); // untouched: follow the latest saved version (allowed during render: guarded by `newer`)
  const afterSave = useCallback(() => {
    if (isNew) {
      setLabel("");
      setBody("");
      setActive(true);
      setPosition((p) => String(Math.min(50, (Number(p) || 0) + 1)));
      return;
    }
    // The saved text is now the base; the refreshed page then brings its new time and is adopted.
    setBase((b) => ({ ...b, label, body, position, active }));
  }, [isNew, label, body, position, active]);
  const [state, action, pending] = useToastAction(saveTermAction, afterSave);
  return (
    <form action={action} className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-5">
      <input type="hidden" name="id" value={term.id} />
      {!isNew && <input type="hidden" name="expectedUpdatedAt" value={base.updatedAt} />}
      {newer && dirty && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-control border border-sun/40 bg-sun-tint px-3 py-2.5 text-[14px] text-ink">
          <p className="flex-1">
            <b className="font-semibold">Another admin saved this term while you were editing.</b> Theirs now reads: &ldquo;{term.label}: {term.body}&rdquo;
          </p>
          <Button variant="secondary" size="sm" onClick={adopt}>
            Use theirs
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setBase((b) => ({ ...b, updatedAt: term.updated_at ?? "" }))}>
            Save mine over theirs
          </Button>
        </div>
      )}
      {isNew && <h2 className="font-serif text-xl font-medium text-ink">Add a term</h2>}
      <div className="grid gap-4 sm:grid-cols-[1fr_110px]">
        <Field name="label" label="Name" value={label} onChange={(e) => setLabel(e.target.value)} limit={60} readOnly={pending} placeholder="Retained search fee" />
        <Field name="position" label="Order" type="number" min={1} max={50} value={position} onChange={(e) => setPosition(e.target.value)} readOnly={pending} />
      </div>
      <Field
        multiline
        name="body"
        label="Text added to the pricing field"
        hint="Write it as the client should read it, with the exact figures."
        value={body}
        onChange={(e) => setBody(e.target.value)}
        limit={500}
        rows={2}
        readOnly={pending}
        placeholder="Retained search fee: 30% of first-year base salary, in three equal instalments."
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-[14px] text-ink">
          <input type="checkbox" name="active" checked={active} onChange={(e) => setActive(e.target.checked)} disabled={pending} className="size-4 accent-primary" />
          Offered on the intake
        </label>
        <Button type="submit" size="sm" pending={pending} pendingLabel="Saving..." disabledReason={newer && dirty ? "Another admin saved this term. Choose above first." : null}>
          {isNew ? "Add term" : "Save"}
        </Button>
      </div>
      {state.ok === false && !pending && (
        <p role="alert" className="text-sm font-medium text-bad-ink">
          {state.message}
        </p>
      )}
    </form>
  );
}
