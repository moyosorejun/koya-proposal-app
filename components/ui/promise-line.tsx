import { cn } from "@/lib/cn";
import { StampIcon } from "@/components/ui/icons";

/**
 * The app's one promise, said plainly where everyone sees it (Mo, 31 Dec): Claude drafts, and nothing
 * reaches a client without an approver (CLAUDE.md rule 4). A soft light passes across it every few
 * seconds; with reduced motion turned on it stays still.
 */
export function PromiseLine({ className }: { className?: string }) {
  return (
    <p className={cn("promise relative inline-flex max-w-full items-center gap-2.5 overflow-hidden rounded-[14px] border border-primary/20 bg-primary/[0.06] py-1.5 pr-4 pl-2 text-[13.5px] leading-snug text-soft", className)}>
      <span className="promise-icon grid size-6 shrink-0 place-items-center rounded-full bg-primary text-white">
        <StampIcon size={13} />
      </span>
      <span>
        The Koya sales team&rsquo;s proposal tool. Claude drafts, and <b className="font-semibold text-ink">nothing reaches a client until an approver signs it off.</b>
      </span>
    </p>
  );
}
