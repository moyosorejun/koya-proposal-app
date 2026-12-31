"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { saveTermAction } from "../proposals/actions";
import { idle, useActionToast } from "../proposals/[id]/use-action-toast";

export type TermRow = { id: string; label: string; body: string; position: number; active: boolean };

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
      {terms.map((t) => (
        <TermForm key={`${t.id}-${t.label}-${t.body}-${t.position}-${t.active}`} term={t} />
      ))}
      <TermForm key={`new-${terms.length}`} term={{ id: "", label: "", body: "", position: next, active: true }} />
    </div>
  );
}

function TermForm({ term }: { term: TermRow }) {
  const [state, action, pending] = useActionState(saveTermAction, idle);
  useActionToast(state);
  const isNew = !term.id;
  return (
    <form action={action} className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-5">
      <input type="hidden" name="id" value={term.id} />
      {isNew && <h2 className="font-serif text-xl font-medium text-ink">Add a term</h2>}
      <div className="grid gap-4 sm:grid-cols-[1fr_110px]">
        <Field name="label" label="Name" defaultValue={term.label} limit={60} readOnly={pending} placeholder="Retained search fee" />
        <Field name="position" label="Order" type="number" min={1} max={50} defaultValue={String(term.position)} readOnly={pending} />
      </div>
      <Field
        multiline
        name="body"
        label="Text added to the pricing field"
        hint="Write it as the client should read it, with the exact figures."
        defaultValue={term.body}
        limit={500}
        rows={2}
        readOnly={pending}
        placeholder="Retained search fee: 30% of first-year base salary, in three equal instalments."
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-[14px] text-ink">
          <input type="checkbox" name="active" defaultChecked={term.active} disabled={pending} className="size-4 accent-primary" />
          Offered on the intake
        </label>
        <Button type="submit" size="sm" pending={pending} pendingLabel="Saving...">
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
