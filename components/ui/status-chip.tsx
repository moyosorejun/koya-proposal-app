import { cn } from "@/lib/cn";
import { STATUS_DISPLAY, type ProposalStatus } from "@/lib/status";
import { Chip } from "./chip";

type Props = {
  status: ProposalStatus;
  /** in_review after an approver asked for changes shows the red "Changes requested" pill. */
  changesRequested?: boolean;
  /** send_failed where the last delivery is "uncertain" adds "May have been sent" (E39). */
  uncertain?: boolean;
  /** One short line of context under the pill, in faint text ("2 gaps to fill"). */
  detail?: string | null;
  /** Shows the detail in amber, for something the viewer has to act on. */
  detailAttention?: boolean;
  className?: string;
};

/** One look for every status, everywhere: a soft pill with a dot and the label (colour is never the only signal). */
export function StatusChip({ status, changesRequested, uncertain, detail, detailAttention, className }: Props) {
  const display = STATUS_DISPLAY[status];
  const showChanges = status === "in_review" && changesRequested;
  const tone = showChanges ? "bad" : display.tone;
  const label = showChanges ? "Changes requested" : display.label;

  return (
    <span className={cn("inline-flex flex-col items-start gap-1", className)}>
      <Chip tone={tone}>
        <span
          aria-hidden="true"
          data-pulse={display.pulse || undefined}
          className={cn("size-[7px] rounded-full bg-current opacity-80", display.pulse && "animate-pulse-dot")}
        />
        {label}
        {status === "send_failed" && uncertain && <span className="font-medium">· May have been sent</span>}
      </Chip>
      {detail && <span className={cn("text-[13px]", detailAttention ? "font-semibold text-sun-ink" : "text-faint")}>{detail}</span>}
    </span>
  );
}
