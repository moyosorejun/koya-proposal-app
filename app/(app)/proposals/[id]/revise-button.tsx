"use client";

import { useActionState, useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { ZapIcon } from "@/components/ui/icons";
import { useElapsedSeconds } from "@/components/ui/use-elapsed";
import { regenerateAction } from "../actions";
import { idle, useActionToast } from "./use-action-toast";

const QUICK_PICKS = ["Make it shorter", "Make it more formal", "Make it warmer", "Use clearer steps", "Use more detail from the supporting notes"];
const MAX = 500;

/** "Revise with Claude" (R5, D43): one section, one instruction, one AI call. */
export function ReviseButton({
  proposalId,
  sectionId,
  label,
  suggestion,
}: {
  proposalId: string;
  sectionId: string;
  label: string;
  /** The approver's latest comment, offered as the starting instruction after changes were requested. */
  suggestion: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [state, action, pending] = useActionState(regenerateAction, idle);
  const seconds = useElapsedSeconds(pending);
  const close = useCallback(() => {
    setOpen(false);
    setInstruction("");
  }, []);
  useActionToast(state, close);

  const start = () => {
    setInstruction(suggestion ? `Answer the approver's comment: ${suggestion}`.slice(0, MAX) : "");
    setOpen(true);
  };
  const add = (pick: string) => setInstruction((cur) => (cur.trim() ? `${cur.trim().replace(/[.;]$/, "")}; ${pick.toLowerCase()}` : pick).slice(0, MAX));
  const tooShort = instruction.trim().length < 3;

  return (
    <>
      <Button variant="ghost" size="sm" onClick={start} aria-label={`Revise ${label} with Claude`} icon={<ZapIcon />}>
        Revise
      </Button>
      <Dialog
        open={open}
        onClose={() => !pending && close()}
        title={`Revise ${label} with Claude`}
        description="Claude rewrites only this section, from the intake and the supporting notes. It cannot add facts that are not in them: anything missing comes back as [Needs input]. About $0.01 per revision (estimate)."
      >
        <form action={action} className="flex flex-col gap-4">
          <input type="hidden" name="proposalId" value={proposalId} />
          <input type="hidden" name="sectionId" value={sectionId} />
          <div className="flex flex-wrap gap-2" role="group" aria-label="Common changes">
            {QUICK_PICKS.map((p) => (
              <button
                key={p}
                type="button"
                disabled={pending}
                onClick={() => add(p)}
                className="rounded-full border border-line-strong px-3 py-1 text-[13px] font-medium text-soft hover:border-field hover:text-ink disabled:opacity-60"
              >
                {p}
              </button>
            ))}
          </div>
          <Field
            multiline
            name="instruction"
            label="What should change?"
            hint="For example: “Lead with the 8-week timeline” or “Explain the guarantee in one sentence”. The other sections stay exactly as they are."
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            limit={MAX}
            rows={4}
            readOnly={pending}
            data-autofocus
          />
          {pending && (
            <p role="status" className="text-[13px] font-semibold text-primary">
              <span aria-hidden="true" className="mr-2 inline-block size-[7px] animate-pulse-dot rounded-full bg-primary align-middle" />
              Claude is revising {label} · {seconds}s. Usually under 30 seconds; the old text stays until the new one is saved.
            </p>
          )}
          {state.ok === false && !pending && (
            <p role="alert" className="text-sm font-medium text-bad-ink">
              {state.message}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={close} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" pending={pending} pendingLabel={`Revising... ${seconds}s`} disabledReason={tooShort ? "Say what should change first." : null} icon={<ZapIcon />}>
              Revise section
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
