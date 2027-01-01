// Admin Overview (D62): site-level figures only. Counts and totals, never a client's name or a proposal's text.
export type DayBucket = { key: string; label: string; value: number };

/** The calendar day of an ISO time in a time zone, as YYYY-MM-DD. */
export function dayKey(iso: string | Date, timeZone: string): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone });
}

/**
 * The last `days` calendar days (oldest first, today last), each with the sum of `value` for the rows on that day.
 * Rows outside the window are ignored; a bad date is skipped.
 */
export function byDay<T>(rows: T[], when: (r: T) => string | null, days: number, now: Date, timeZone: string, value: (r: T) => number = () => 1): DayBucket[] {
  const buckets: DayBucket[] = [];
  const index = new Map<string, DayBucket>();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86_400_000);
    const b = { key: dayKey(d, timeZone), label: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone }), value: 0 };
    buckets.push(b);
    index.set(b.key, b);
  }
  for (const r of rows) {
    const w = when(r);
    if (!w || Number.isNaN(Date.parse(w))) continue;
    const b = index.get(dayKey(w, timeZone));
    if (b) b.value += value(r);
  }
  return buckets;
}

/** Share of successes as a whole percentage, or null when there is nothing to count. */
export function successRate(ok: number, total: number): number | null {
  return total > 0 ? Math.round((ok / total) * 100) : null;
}

export const STAGES = [
  { key: "drafting", label: "Drafting", statuses: ["draft", "generating", "generation_failed", "in_review"] },
  { key: "awaiting", label: "Awaiting approval", statuses: ["pending_approval"] },
  { key: "approved", label: "Approved, not sent", statuses: ["approved", "sending", "send_failed"] },
  { key: "sent", label: "Sent", statuses: ["sent"] },
] as const;

/** How many proposals are at each stage: counts only. */
export function stageCounts(statuses: string[]): { key: string; label: string; value: number }[] {
  return STAGES.map((s) => ({ key: s.key, label: s.label, value: statuses.filter((x) => (s.statuses as readonly string[]).includes(x)).length }));
}
