import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** 08: an empty state says what goes here and offers the next action. A small stack of paper, no decoration beyond that. */
export function EmptyState({
  title,
  children,
  action,
  className,
}: {
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("rounded-panel border border-dashed border-line-strong bg-surface px-6 py-14 text-center", className)}>
      <div className="mx-auto flex max-w-md flex-col items-center gap-3">
        <PaperStack />
        <h2 className="font-serif text-2xl font-medium text-ink">{title}</h2>
        {children && <div className="text-soft">{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}

function PaperStack() {
  return (
    <div aria-hidden="true" className="relative mb-2 h-16 w-14">
      <span className="absolute inset-0 translate-x-2 -translate-y-1 rotate-6 rounded-sm border border-line-strong bg-paper" />
      <span className="absolute inset-0 rounded-sm border border-line-strong bg-paper shadow-doc">
        <span className="absolute top-3 left-2.5 h-0.5 w-5 bg-primary" />
        <span className="absolute top-6 left-2.5 h-1 w-7 rounded-full bg-line" />
        <span className="absolute top-8.5 left-2.5 h-1 w-5 rounded-full bg-line" />
      </span>
    </div>
  );
}
