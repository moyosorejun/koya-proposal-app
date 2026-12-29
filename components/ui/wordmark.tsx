import { cn } from "@/lib/cn";

/** The lowercase wordmark from 08: koya.proposals, with the dot in primary blue. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("font-display text-xl font-extrabold tracking-tight text-ink", className)}>
      koya<span className="text-primary">.</span>proposals
    </span>
  );
}
