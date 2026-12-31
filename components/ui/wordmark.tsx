import { cn } from "@/lib/cn";
import { BrandMark } from "./icons";

/** The Koya mark plus "Koya Talent" over "Proposals" (Koya Studio, D45; Koya Talent first, D57). */
export function Wordmark({ className, inverse = false }: { className?: string; inverse?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", inverse ? "text-white" : "text-ink", className)}>
      <BrandMark size={30} className={cn("shrink-0", inverse ? "text-white" : "text-primary")} />
      <span className="nav-text flex flex-col leading-tight">
        <span className="text-[15px] font-bold tracking-tight">Koya Talent</span>
        <span className={cn("text-[12.5px] font-medium", inverse ? "text-white/75" : "text-soft")}>Proposals</span>
      </span>
    </span>
  );
}
