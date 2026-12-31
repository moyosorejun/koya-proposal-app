"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { TZ_COOKIE } from "@/lib/time-zone";

/**
 * Tells the server this browser's time zone, so "today", the greeting and dates match the
 * viewer's clock (someone in Lagos at 00:30 sees the new day, not London's). Runs once per visit;
 * refreshes the page only when the zone was missing or has changed.
 */
export function TimeZoneSync() {
  const router = useRouter();
  useEffect(() => {
    let zone: string;
    try {
      zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return;
    }
    if (!zone) return;
    const current = document.cookie
      .split("; ")
      .find((c) => c.startsWith(`${TZ_COOKIE}=`))
      ?.slice(TZ_COOKIE.length + 1);
    if (current && decodeURIComponent(current) === zone) return;
    document.cookie = `${TZ_COOKIE}=${encodeURIComponent(zone)}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
    router.refresh();
  }, [router]);
  return null;
}
