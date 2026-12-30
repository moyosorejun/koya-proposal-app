"use client";

import { useEffect, useState, type ReactNode } from "react";
import { MenuIcon, XIcon } from "@/components/ui/icons";

/**
 * Below 768px the sidebar becomes a top bar with a Menu button that opens the same
 * sidebar as a sheet. Escape, the backdrop and any link inside close it.
 * (No usePathname here: the shell is outside <Suspense>, see fix log 29 Dec.)
 */
export function MobileMenu({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-label={open ? "Close menu" : "Open menu"}
        className="grid size-9 place-items-center rounded-control text-soft hover:bg-hover hover:text-ink"
      >
        {open ? <XIcon size={20} /> : <MenuIcon size={20} />}
      </button>
      <div hidden={!open} className="fixed inset-0 top-14 z-40 bg-ink/30" onClick={() => setOpen(false)}>
        <div
          id="mobile-nav"
          className="flex h-full w-72 max-w-[85vw] animate-fade-in flex-col border-r border-line bg-surface p-3"
          onClick={(e) => {
            e.stopPropagation();
            if ((e.target as HTMLElement).closest("a")) setOpen(false);
          }}
        >
          {children}
        </div>
      </div>
    </>
  );
}
