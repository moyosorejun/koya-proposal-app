import { cn } from "@/lib/cn";

/**
 * The approval seal: a circular "APPROVED · name · date" stamp, slightly rotated,
 * solid ring plus dashed outer ring, in teal. Shown only on approved and sent proposals.
 * `stamp` plays the stamping motion once (used right after an approver approves).
 */
export function ApprovalSeal({ date, by = "Koya Talent", stamp = false, className }: { date: string; by?: string; stamp?: boolean; className?: string }) {
  return (
    <div
      role="img"
      aria-label={`Approved by ${by} on ${date}`}
      data-stamp={stamp || undefined}
      className={cn("relative grid size-28 shrink-0 -rotate-8 place-items-center text-primary", stamp && "animate-stamp", className)}
    >
      <svg aria-hidden="true" viewBox="0 0 112 112" className="absolute inset-0" fill="none">
        <circle cx="56" cy="56" r="54" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 4" />
        <circle cx="56" cy="56" r="47" stroke="currentColor" strokeWidth="2" />
      </svg>
      <div className="relative flex max-w-[5.5rem] flex-col items-center text-center leading-none" aria-hidden="true">
        <span className="text-[13px] font-bold tracking-[0.14em]">APPROVED</span>
        <span className="mt-1.5 truncate text-[10px] font-semibold text-soft">{by}</span>
        <span className="tabular mt-1 text-[9.5px] font-medium text-soft">{date}</span>
      </div>
    </div>
  );
}
