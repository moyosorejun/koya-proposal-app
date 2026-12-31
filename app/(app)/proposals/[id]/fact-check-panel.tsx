"use client";

import { useActionState, useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { dismissFlagAction } from "../actions";
import { idle, useActionToast } from "./use-action-toast";

export type FlagView = { sectionId: string; sectionKey: string; sectionLabel: string; value: string; reason: string };
export type CheckedView = { id: string; value: string; sectionLabel: string; by: string; reason: string; when: string };

/** The fact check in the rail (A6): each value nobody gave us, where it is, and how to resolve it. */
export function FactCheckPanel({
  proposalId,
  flags,
  checked,
  canDismiss,
  failed,
}: {
  proposalId: string;
  flags: FlagView[];
  checked: CheckedView[];
  /** null = may dismiss; a string says why not. */
  canDismiss: string | null;
  failed: boolean;
}) {
  const [target, setTarget] = useState<FlagView | null>(null);
  const [reason, setReason] = useState("");
  const [state, action, pending] = useActionState(dismissFlagAction, idle);
  const close = useCallback(() => {
    setTarget(null);
    setReason("");
  }, []);
  useActionToast(state, close);

  return (
    <>
      {failed ? (
        <p role="alert" className="font-medium text-bad-ink">
          The fact check could not run, so submit and approval are blocked. Reload the page in a minute.
        </p>
      ) : flags.length === 0 ? (
        checked.length === 0 ? (
          <p className="text-soft">Every price, date and number matches the intake, the notes or the standard terms.</p>
        ) : (
          // Side-panel finding: "everything matches" was not true once a person had accepted a value.
          <p className="text-soft">
            Nothing left to resolve. {checked.length} {checked.length === 1 ? "value is" : "values are"} not in the inputs and {checked.length === 1 ? "was" : "were"} accepted by a person: read the reasons below before approving.
          </p>
        )
      ) : (
        <>
          <p className="mb-2 text-[12.5px] text-faint">Not found in the inputs. Fix the text, or dismiss with a reason. Submit and approval wait until each is resolved.</p>
          <ul className="flex flex-col gap-2.5">
            {flags.map((f) => (
              <li key={`${f.sectionId}-${f.value}`} className="rounded-control border border-sun/60 bg-sun/10 px-3 py-2">
                <p>
                  <b className="font-semibold text-ink">{f.value}</b>{" "}
                  <a href={`#${f.sectionKey}`} className="text-faint hover:text-ink hover:underline">
                    in {f.sectionLabel}
                  </a>
                </p>
                <p className="text-[12.5px] text-soft">{f.reason}</p>
                {canDismiss === null && (
                  <button type="button" onClick={() => setTarget(f)} className="mt-1 text-[13px] font-semibold text-primary hover:underline">
                    Dismiss with a reason
                  </button>
                )}
              </li>
            ))}
          </ul>
          {canDismiss !== null && <p className="mt-2 text-[12.5px] text-faint">{canDismiss}</p>}
        </>
      )}

      {checked.length > 0 && (
        <details className="mt-3" open={flags.length === 0}>
          <summary className="cursor-pointer py-1 font-semibold text-primary hover:underline">
            {checked.length} {checked.length === 1 ? "value" : "values"} checked by a person
          </summary>
          <ul className="mt-1 flex flex-col gap-2">
            {checked.map((c) => (
              <li key={c.id} className="text-soft">
                <b className="font-semibold text-ink">{c.value}</b> in {c.sectionLabel}: “{c.reason}”
                <span className="block text-[12px] text-faint">
                  {c.by} · {c.when}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <Dialog
        open={target !== null}
        onClose={() => !pending && close()}
        title={target ? `Dismiss the flag on ${target.value}` : "Dismiss flag"}
        description="Say where this value comes from, for example “agreed on the call, see notes”. Your name and reason are shown to the approver and kept in the history."
      >
        {target && (
          <form action={action} className="flex flex-col gap-4">
            <input type="hidden" name="proposalId" value={proposalId} />
            <input type="hidden" name="sectionId" value={target.sectionId} />
            <input type="hidden" name="value" value={target.value} />
            <Field
              multiline
              name="reason"
              label="Why is this value right?"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              limit={500}
              rows={3}
              readOnly={pending}
              data-autofocus
            />
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="secondary" onClick={close} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" pending={pending} pendingLabel="Dismissing..." disabledReason={reason.trim().length < 5 ? "Write a short reason first." : null}>
                Dismiss flag
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}
