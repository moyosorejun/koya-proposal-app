// The daily stuck check (A20, D23). Vercel Cron calls this once a day (the Hobby limit) with
// `Authorization: Bearer <CRON_SECRET>`. It is the only route the proxy lets through without a
// signed-in user, so the secret is the whole lock: anything else gets 401 and is logged.
// Page loads run the same check, so this is the backstop for proposals nobody opens.
import { NextResponse, type NextRequest } from "next/server";
import { checkCronAuth } from "@/lib/cron-auth";
import { cronEnv } from "@/lib/env";
import { logEvent } from "@/lib/events";
import { runWatchdogWithHeartbeat } from "@/lib/proposal/watchdog";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: NextRequest) {
  let secret: string | undefined;
  try {
    secret = cronEnv().CRON_SECRET;
  } catch {
    secret = undefined;
  }
  const auth = checkCronAuth(request.headers.get("authorization"), secret);
  if (auth !== "ok") {
    // No detail from the request is stored: it may be anything a stranger sent.
    await logEvent({
      type: "cron_refused",
      status: "error",
      message: auth === "not_configured" ? "The daily check was called but CRON_SECRET is not set, so it was refused." : "A call to the daily check was refused: wrong or missing secret.",
      detail: { reason: auth },
    });
    return NextResponse.json({ ok: false }, { status: auth === "not_configured" ? 503 : 401 });
  }

  try {
    const result = await runWatchdogWithHeartbeat(createAdminClient(), "cron");
    return NextResponse.json({ ok: result.errors.length === 0, found: result.found, fixed: result.fixed, heartbeat: result.heartbeat });
  } catch (err) {
    console.error(`[cron] watchdog failed: ${err instanceof Error ? err.message : String(err)}`);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
