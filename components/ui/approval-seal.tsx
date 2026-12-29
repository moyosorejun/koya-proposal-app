import { cn } from "@/lib/cn";

/**
 * 08 signature 3: the approval seal. A circular "APPROVED · Koya Talent · date" stamp,
 * slightly rotated, solid ring plus dashed outer ring, in primary blue.
 * Shown only on approved and sent proposals; the caller removes it when approval is cleared.
 */
export function ApprovalSeal({ date, className }: { date: string; className?: string }) {
  return (
    <div
      role="img"
      aria-label={`Approved by Koya Talent on ${date}`}
      className={cn("relative grid size-32 shrink-0 -rotate-8 place-items-center text-primary", className)}
    >
      <svg aria-hidden="true" viewBox="0 0 112 112" className="absolute inset-0" fill="none">
        <circle cx="56" cy="56" r="54" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 4" />
        <circle cx="56" cy="56" r="46" stroke="currentColor" strokeWidth="2.5" />
      </svg>
      <div className="relative flex flex-col items-center leading-none" aria-hidden="true">
        <span className="font-display text-[13px] font-extrabold tracking-[0.1em]">APPROVED</span>
        <span className="mt-1.5 text-[10px] font-semibold tracking-wide">Koya Talent</span>
        <span className="tabular mt-1 text-[9.5px] font-medium">{date}</span>
      </div>
    </div>
  );
}
