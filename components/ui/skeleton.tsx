import { cn } from "@/lib/cn";

/** A grey block shaped like the content that is loading (08: skeletons, not spinners). */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("block animate-pulse rounded-md bg-line", className)} />;
}

/** Skeleton rows shaped like the proposals table: tile, name, dashes, pill, owner, time. */
export function SkeletonRows({ rows = 3, label = "Loading" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col divide-y divide-line border-y border-line">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-3 py-4">
          <Skeleton className="size-9 rounded-stat" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3.5 w-2/5 max-w-48" />
            <Skeleton className="h-3 w-1/4 max-w-28" />
          </div>
          <Skeleton className="hidden h-1.5 w-32 rounded-full md:block" />
          <Skeleton className="hidden h-6 w-32 rounded-full sm:block" />
          <Skeleton className="hidden h-6 w-24 rounded-full lg:block" />
        </div>
      ))}
    </div>
  );
}
