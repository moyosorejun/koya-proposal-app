import "server-only";
import { cookies } from "next/headers";
import { safeTimeZone, TZ_COOKIE } from "./time-zone";

/** The signed-in viewer's time zone, from the cookie their browser set (London if none). */
export async function viewerTimeZone(): Promise<string> {
  const store = await cookies();
  const raw = store.get(TZ_COOKIE)?.value;
  if (!raw) return safeTimeZone(null);
  try {
    return safeTimeZone(decodeURIComponent(raw));
  } catch {
    return safeTimeZone(null); // a malformed cookie (e.g. "%E0") falls back to London instead of breaking the page
  }
}
