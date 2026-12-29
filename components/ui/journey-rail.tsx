import { cn } from "@/lib/cn";
import { RAIL_LABELS, railSteps, type ProposalStatus } from "@/lib/status";

const STEP_COLOUR = { done: "bg-primary", failed: "bg-bad-ink", todo: "bg-line" } as const;
const STEP_WORD = { done: "done", failed: "failed", todo: "not reached" } as const;

/**
 * 08 signature 2: four segments (Draft, In review, Awaiting approval, Sent).
 * Small in dashboard rows; with labels in the editor header.
 */
export function JourneyRail({
  status,
  withLabels = false,
  className,
}: {
  status: ProposalStatus;
  withLabels?: boolean;
  className?: string;
}) {
  const steps = railSteps(status);
  const summary = steps.map((s, i) => `${RAIL_LABELS[i]} ${STEP_WORD[s]}`).join(", ");

  return (
    <div className={cn("flex flex-col gap-1.5", className)} role="img" aria-label={`Progress: ${summary}`}>
      <div className={cn("flex gap-1", withLabels ? "w-full" : "w-24")}>
        {steps.map((s, i) => (
          <span key={i} className={cn("h-1.5 flex-1 rounded-full", STEP_COLOUR[s])} />
        ))}
      </div>
      {withLabels && (
        <div className="flex gap-1 text-[12px] font-medium text-faint" aria-hidden="true">
          {RAIL_LABELS.map((label, i) => (
            <span key={label} className={cn("flex-1", steps[i] === "done" && "text-primary-ink", steps[i] === "failed" && "text-bad-ink")}>
              {label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
