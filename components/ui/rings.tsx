import { cn } from "@/lib/cn";

/**
 * The geometric accent from 08: two thin concentric circles, the outer one dashed.
 * Only on the login page, empty states, the client cover and the "Waiting on you" card.
 */
export function Rings({ className, dashedClassName }: { className?: string; dashedClassName?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 200 200" fill="none" className={cn("text-primary", className)}>
      <circle cx="100" cy="100" r="62" stroke="currentColor" strokeWidth="1.5" />
      <circle
        cx="100"
        cy="100"
        r="90"
        strokeWidth="1.5"
        strokeDasharray="6 7"
        className={cn("stroke-current", dashedClassName)}
      />
    </svg>
  );
}
