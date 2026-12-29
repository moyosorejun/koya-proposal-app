import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "error" | "info" | "attention" | "success";

const TONES: Record<Tone, string> = {
  error: "border-bad-ink/25 bg-bad text-bad-ink",
  info: "border-primary/20 bg-tint text-primary-ink",
  attention: "border-sun-ink/20 bg-sun-tint text-sun-ink",
  success: "border-mint-ink/20 bg-mint text-mint-ink",
};

/**
 * An inline message box. 08: an error says what happened and what to do next,
 * and offers Retry when retrying is safe. Never "Something went wrong".
 */
export function Alert({
  tone = "error",
  title,
  children,
  action,
  className,
}: {
  tone?: Tone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex flex-col gap-3 rounded-control border px-4 py-3 text-sm sm:flex-row sm:items-center", TONES[tone], className)}
    >
      <div className="flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(Boolean(title) && "mt-0.5", "font-medium")}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
