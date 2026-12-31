import type { ReactNode } from "react";
import Link from "next/link";

/**
 * The "Waiting on you" strip at the top of the dashboard: the one thing this person
 * should do next, in their role. Hidden when nothing is waiting on them.
 */
export function WaitingStrip({
  icon,
  title,
  detail,
  actionLabel,
  href,
  more,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
  actionLabel: string;
  href: string;
  /** "and 2 more waiting" */
  more?: string | null;
}) {
  return (
    <section aria-label="Waiting on you" className="flex animate-fade-in flex-wrap items-center gap-4 rounded-panel bg-primary px-5 py-4 text-white">
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-stat bg-white/15">
        {icon}
      </span>
      <div className="min-w-[200px] flex-1">
        <p className="text-[12.5px] font-semibold text-on-primary-faint">Waiting on you{more ? ` · ${more}` : ""}</p>
        <p className="text-base font-bold">{title}</p>
        <p className="text-[13.5px] text-on-primary-faint">{detail}</p>
      </div>
      <Link href={href} className="inline-flex h-9 w-full items-center justify-center rounded-control bg-white sm:w-auto px-3.5 text-sm font-semibold text-primary-ink transition-colors hover:bg-tint">
        {actionLabel}
      </Link>
    </section>
  );
}
