import { cn } from "@/lib/cn";
import { BrandMark } from "./icons";

/** The Koya mark plus "Koya Proposals" (Koya Studio, D45). */
export function Wordmark({ className, inverse = false }: { className?: string; inverse?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-[15px] font-bold tracking-tight", inverse ? "text-white" : "text-ink", className)}>
      <BrandMark className={inverse ? "text-white" : "text-primary"} />
      <span className="nav-text">Koya Proposals</span>
    </span>
  );
}
