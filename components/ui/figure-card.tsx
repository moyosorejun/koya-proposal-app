import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { FigureTone } from "@/lib/ui/tokens";
import { CountUp } from "./count-up";

const TONES: Record<FigureTone, string> = {
  teal: "bg-[#EAF3F4] border-[#D3E5E7] text-primary",
  amber: "bg-sun-tint border-[#F0E0BF] text-sun-ink",
  green: "bg-mint border-[#D2E8DB] text-mint-ink",
  blue: "bg-blue-tint border-[#D5E2F3] text-blue-ink",
};

/** One dashboard figure: icon, label, a big number (counts up), and one line of context. */
export function FigureCard({
  tone,
  icon,
  label,
  value,
  unit,
  detail,
  href,
}: {
  tone: FigureTone;
  icon: ReactNode;
  label: string;
  /** A count, or null when there is nothing to measure yet (shows "None yet"). */
  value: number | null;
  /** Shown after the number, e.g. "min". */
  unit?: string;
  detail: string;
  href?: string;
}) {
  const body = (
    <>
      <span aria-hidden="true" className="mb-3 grid size-[30px] place-items-center rounded-[8px] bg-white ring-1 ring-current/15">
        {icon}
      </span>
      <span className="block text-[13px] font-semibold">{label}</span>
      <span className="tabular mt-0.5 block text-[30px] leading-tight font-semibold tracking-tight">
        {value === null ? (
          <span className="text-[22px]">None yet</span>
        ) : (
          <>
            <CountUp value={value} />
            {unit && <span className="ml-1.5 text-[22px]">{unit}</span>}
          </>
        )}
      </span>
      <span className="mt-0.5 block text-[12.5px] opacity-90">{detail}</span>
    </>
  );
  const classes = cn("block rounded-stat border px-5 py-[18px]", TONES[tone]);
  if (href) {
    return (
      <a href={href} className={cn(classes, "transition-transform hover:-translate-y-0.5")}>
        {body}
      </a>
    );
  }
  return <div className={classes}>{body}</div>;
}
