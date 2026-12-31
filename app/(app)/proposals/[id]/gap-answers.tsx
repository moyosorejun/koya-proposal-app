"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { answerGapAction } from "../actions";
import { idle, useActionToast } from "./use-action-toast";

export type GapView = { sectionId: string; sectionKey: string; sectionLabel: string; version: number; raw: string; what: string; index: number };

/** D43: each [Needs input] is a question with its own answer box. The answer replaces that one marker. */
export function GapAnswers({ proposalId, gaps }: { proposalId: string; gaps: GapView[] }) {
  return (
    <ul className="mt-2.5 flex flex-col gap-2.5">
      {gaps.map((g) => (
        // Keyed by the exact marker and version, so a row never inherits another gap's error after the text moves.
        <GapRow key={`${g.sectionId}-${g.version}-${g.index}-${g.raw}`} proposalId={proposalId} gap={g} />
      ))}
    </ul>
  );
}

function GapRow({ proposalId, gap }: { proposalId: string; gap: GapView }) {
  const [answer, setAnswer] = useState("");
  const [state, action, pending] = useActionState(answerGapAction, idle);
  // Refusals show under the box only (not also as a toast that stays after the gap is answered).
  useActionToast(state.ok === false ? idle : state);
  // The refusal disappears as soon as the answer is changed.
  const [editedAfter, setEditedAfter] = useState<number | undefined>(undefined);
  const id = `gap-${gap.sectionId}-${gap.index}`;
  return (
    <li className="rounded-control border border-sun/60 bg-sun/10 px-3 py-2">
      <form action={action} className="flex flex-col gap-1.5">
        <input type="hidden" name="proposalId" value={proposalId} />
        <input type="hidden" name="sectionId" value={gap.sectionId} />
        <input type="hidden" name="version" value={gap.version} />
        <input type="hidden" name="marker" value={gap.raw} />
        <input type="hidden" name="index" value={gap.index} />
        <label htmlFor={id} className="text-ink">
          <span className="font-semibold">{gap.what.charAt(0).toUpperCase() + gap.what.slice(1)}</span>{" "}
          <a href={`#${gap.sectionKey}`} className="text-faint hover:text-ink hover:underline">
            in {gap.sectionLabel}
          </a>
        </label>
        <div className="flex gap-2">
          <input
            id={id}
            name="answer"
            value={answer}
            onChange={(e) => {
              setAnswer(e.target.value);
              setEditedAfter(state.at);
            }}
            readOnly={pending}
            maxLength={2000}
            autoComplete="off"
            placeholder="Type the answer"
            className="min-w-0 flex-1 rounded-control border border-line-strong bg-surface px-2.5 py-1.5 text-[13.5px] text-ink placeholder:text-faint focus-visible:border-primary"
          />
          <Button type="submit" size="sm" pending={pending} pendingLabel="Filling..." disabledReason={answer.trim() ? null : "Type the answer first."} reasonId={`${id}-hint`}>
            Fill in
          </Button>
        </div>
        <span id={`${id}-hint`} className="sr-only">
          Type the answer first. It replaces the marker in the text.
        </span>
        {state.ok === false && !pending && editedAfter !== state.at && (
          <p role="alert" className="text-[12.5px] font-medium text-bad-ink">
            {state.message}
          </p>
        )}
      </form>
    </li>
  );
}
