"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDownIcon, ListIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

export type ContentsItem = { key: string; label: string; number: number | null; sub: boolean; mark: "gap" | "changed" | null };

/** The proposal's contents in a small menu in the top bar, so the document keeps the centre of the page. */
export function ContentsMenu({ items }: { items: ContentsItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (items.length === 0) return null;
  const flagged = items.filter((i) => i.mark).length;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={menuId}
        className="inline-flex h-9 items-center gap-[7px] rounded-control px-2.5 text-sm font-semibold text-soft hover:bg-hover hover:text-ink"
      >
        <ListIcon /> Contents
        {flagged > 0 && <span className="size-1.5 rounded-full bg-sun" aria-label={`${flagged} sections need a look`} />}
        <ChevronDownIcon className={cn("transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <nav id={menuId} aria-label="Proposal contents" className="absolute top-11 right-0 z-20 w-64 max-w-[calc(100vw-2rem)] animate-fade-in sm:right-auto sm:left-0 rounded-panel border border-line-strong bg-surface p-2 shadow-menu">
          <ol>
            {items.map((i, n) => (
              <li key={`${i.key}-${n}`}>
                <a
                  href={`#${i.key}`}
                  onClick={() => setOpen(false)}
                  className={cn("flex items-baseline gap-2 rounded-[6px] px-2 py-1.5 text-[13.5px] text-soft hover:bg-hover hover:text-ink", i.sub && "pl-7")}
                >
                  {!i.sub && <span className="tabular w-3 text-[12px] text-faint">{i.number}</span>}
                  <span className="flex-1">{i.label}</span>
                  {i.mark && (
                    <span className="flex items-center gap-1 self-center text-[11.5px] font-semibold text-sun-ink">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-sun" />
                      {i.mark === "gap" ? "Gap" : "Changed"}
                    </span>
                  )}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}
    </div>
  );
}
