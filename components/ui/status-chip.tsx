import { cn } from "@/lib/cn";
import { STATUS_DISPLAY, type ProposalStatus } from "@/lib/status";
import { Chip } from "./chip";

type Props = {
  status: ProposalStatus;
  /** in_review with an open approver comment shows the lilac "Changes requested" chip. */
  changesRequested?: boolean;
  /** send_failed where the last delivery is "uncertain" adds "May have been sent" (E39). */
  uncertain?: boolean;
  /** One short line of context under the chip, in faint text ("2 gaps to fill"). */
  detail?: string | null;
  className?: string;
};

/** One look for every status, everywhere (08 status chip table): dot + label. */
export function StatusChip({ status, changesRequested, uncertain, detail, className }: Props) {
  const display = STATUS_DISPLAY[status];
  const showChanges = status === "in_review" && changesRequested;
  const tone = showChanges ? "lilac" : display.tone;
  const label = showChanges ? "Changes requested" : display.label;

  return (
    <span className={cn("inline-flex flex-col items-start gap-0.5", className)}>
      <Chip tone={tone}>
        <span
          aria-hidden="true"
          data-pulse={display.pulse || undefined}
          className={cn("size-1.5 rounded-full bg-current", display.pulse && "animate-pulse-dot")}
        />
        {label}
        {status === "send_failed" && uncertain && <span className="font-medium">· May have been sent</span>}
      </Chip>
      {detail && <span className="text-[13px] text-faint">{detail}</span>}
    </span>
  );
}
