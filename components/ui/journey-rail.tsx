import type { CSSProperties } from "react";
import { cn } from "@/lib/cn";
import { RAIL_LABELS, railSteps, type ProposalStatus } from "@/lib/status";

const STEP_WORD = { done: "done", failed: "failed", todo: "not reached" } as const;

/**
 * The progress dashes (Mo's Ocean design, kept in Koya Studio): four steps
 * (Draft, In review, Awaiting approval, Sent). Done steps fill in teal one after another,
 * a failed step fills red. `order` staggers the fill across rows of a table.
 */
export function JourneyRail({
  status,
  withLabels = false,
  order = 0,
  className,
}: {
  status: ProposalStatus;
  withLabels?: boolean;
  /** Position of this rail in a list, so the fills ripple down the table. */
  order?: number;
  className?: string;
}) {
  const steps = railSteps(status);
  const summary = steps.map((s, i) => `${RAIL_LABELS[i]} ${STEP_WORD[s]}`).join(", ");

  return (
    <div className={cn("flex flex-col gap-1.5", className)} role="img" aria-label={`Progress: ${summary}`}>
      <div className={cn("flex gap-[5px]", withLabels && "w-full")}>
        {steps.map((s, i) => (
          <span
            key={i}
            data-step={s}
            style={{ "--k": order * 4 + i, "--dash": s === "failed" ? "var(--color-bad-ink)" : undefined } as CSSProperties}
            className={cn("relative h-[5px] overflow-hidden rounded-full bg-line", withLabels ? "flex-1" : "w-[30px]", s !== "todo" && "dash-fill")}
          />
        ))}
      </div>
      {withLabels && (
        <div className="flex gap-[5px] text-[12px] font-medium text-faint" aria-hidden="true">
          {RAIL_LABELS.map((label, i) => (
            <span key={label} className={cn("flex-1", steps[i] === "done" && "text-primary", steps[i] === "failed" && "text-bad-ink")}>
              {label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** The same component under the name used in the design plan. */
export const ProgressDashes = JourneyRail;
