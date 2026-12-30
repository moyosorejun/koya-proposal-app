import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { ChipTone } from "@/lib/ui/tokens";

export const CHIP_TONE_CLASSES: Record<ChipTone, string> = {
  neutral: "bg-draft text-soft",
  info: "bg-blue-tint text-blue-ink",
  attention: "bg-sun-tint text-sun-ink",
  lilac: "bg-v-lilac text-v-lilac-ink",
  approved: "bg-mint text-mint-ink",
  success: "bg-tint text-primary",
  bad: "bg-bad text-bad-ink",
};

/** Small soft pill with text (status, role, "2 gaps"). Colour is never the only signal. */
export function Chip({
  tone = "neutral",
  children,
  className,
}: {
  tone?: ChipTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-[7px] rounded-full px-2.5 py-[3px] text-[13px] leading-5 font-semibold whitespace-nowrap",
        CHIP_TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** The small square role tag beside a name ("Approver"), as in the editor's top bar. */
export function RoleTag({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("inline-block rounded px-1.5 py-px text-[11px] font-bold tracking-wide text-primary bg-tint", className)}>{children}</span>;
}
