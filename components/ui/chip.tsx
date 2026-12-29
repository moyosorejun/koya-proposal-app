import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { ChipTone } from "@/lib/ui/tokens";

export const CHIP_TONE_CLASSES: Record<ChipTone, string> = {
  neutral: "bg-draft text-soft",
  info: "bg-tint text-primary-ink",
  attention: "bg-sun-tint text-sun-ink",
  lilac: "bg-v-lilac text-v-lilac-ink",
  approved: "bg-ink text-white",
  success: "bg-mint text-mint-ink",
  bad: "bg-bad text-bad-ink",
};

/** Small pill with text (role, Admin, "AI draft"). Colour is never the only signal. */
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
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] leading-5 font-semibold whitespace-nowrap",
        CHIP_TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
