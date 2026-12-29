import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Rings } from "./rings";

/** 08: an empty state says what goes here and offers the next action. */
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
    <div
      className={cn(
        "relative overflow-hidden rounded-panel border border-line bg-surface px-6 py-14 text-center shadow-lift",
        className,
      )}
    >
      <Rings className="pointer-events-none absolute -top-16 -right-16 size-48 text-primary/15" />
      <div className="relative mx-auto flex max-w-md flex-col items-center gap-3">
        <h2 className="font-display text-xl font-semibold text-ink">{title}</h2>
        {children && <div className="text-soft">{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}
