import "server-only";
import { cookies } from "next/headers";
import { safeTimeZone, TZ_COOKIE } from "./time-zone";

/** The signed-in viewer's time zone, from the cookie their browser set (London if none). */
export async function viewerTimeZone(): Promise<string> {
  const store = await cookies();
  const raw = store.get(TZ_COOKIE)?.value;
  return safeTimeZone(raw ? decodeURIComponent(raw) : null);
}
