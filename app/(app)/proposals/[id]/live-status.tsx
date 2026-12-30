"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** While a proposal is generating or sending (possibly started by someone else), check for the result every few seconds. */
export function AutoRefresh({ every = 5000, stopAfterMs = 6 * 60_000 }: { every?: number; stopAfterMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - started > stopAfterMs) return clearInterval(timer);
      router.refresh();
    }, every);
    return () => clearInterval(timer);
  }, [router, every, stopAfterMs]);
  return null;
}

/** Seconds since a server timestamp, ticking. Never negative, even if this computer's clock is behind. */
export function SinceSeconds({ since }: { since: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  if (now === null) return null;
  const s = Math.max(0, Math.floor((now - new Date(since).getTime()) / 1000));
  return <span className="tabular">{s < 120 ? `${s}s` : `${Math.floor(s / 60)} min`}</span>;
}
