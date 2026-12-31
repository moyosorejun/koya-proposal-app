"use client";

import { useEffect, useRef } from "react";

/**
 * Keeps the red TEST MODE banners in view while the page scrolls (side-panel finding 9), under the
 * mobile top bar. Its height is shared as --banner-h, so the editor's own sticky bar sits just below
 * it instead of being covered. Only shown while a TEST MODE failure is armed, so normal pages lose no room.
 */
export function BannerDock({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const set = () => root.style.setProperty("--banner-h", `${el.offsetHeight}px`);
    set();
    const observer = new ResizeObserver(set);
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--banner-h");
    };
  }, []);
  return (
    <div ref={ref} className="sticky top-14 z-30 md:top-0">
      {children}
    </div>
  );
}
