// Checks the daily job's secret (the instructor's "endpoint without authentication" point).
// Vercel sends `Authorization: Bearer <CRON_SECRET>`. Compared in constant time, so the answer time
// does not reveal how much of a guess was right. No secret configured means nobody gets in.
import { createHash, timingSafeEqual } from "node:crypto";

export type CronAuth = "ok" | "not_configured" | "refused";

export function checkCronAuth(header: string | null, secret: string | undefined): CronAuth {
  if (!secret || secret.length < 16) return "not_configured";
  if (!header || !header.startsWith("Bearer ")) return "refused";
  // Hash both sides first so the compared buffers always have the same length.
  const given = createHash("sha256").update(header.slice("Bearer ".length)).digest();
  const expected = createHash("sha256").update(secret).digest();
  return timingSafeEqual(given, expected) ? "ok" : "refused";
}
