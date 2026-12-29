import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

type CardProps = HTMLAttributes<HTMLElement> & {
  title?: ReactNode;
  /** Right side of the title row (a link or a small action). */
  action?: ReactNode;
  as?: "section" | "div" | "article";
  padded?: boolean;
};

/** A white panel: 1px border, very soft lift, 16px radius (08 shape rules). */
export function Card({ title, action, as: Tag = "section", padded = true, className, children, ...rest }: CardProps) {
  return (
    <Tag className={cn("rounded-panel border border-line bg-surface shadow-lift", padded && "p-5 sm:p-6", className)} {...rest}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </Tag>
  );
}
