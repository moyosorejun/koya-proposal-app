// Sign out as a plain POST to a fixed URL, not a server action.
// A server action is addressed by an ID that changes with every build, so a page opened before a
// deploy could not sign out after it ("Failed to find Server Action"). This URL never changes.
import { NextResponse, type NextRequest } from "next/server";
import { getAuthState } from "@/lib/auth";
import { logEvent } from "@/lib/events";
import { sameOrigin } from "@/lib/same-origin";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const login = new URL("/login?signed_out=1", request.url);
  if (!sameOrigin(request)) return new NextResponse("Sign out must come from this site.", { status: 403 });
  // Signing out must still work if the profile cannot be read, so a failed lookup is ignored.
  const state = await getAuthState().catch(() => null);
  if (state?.status === "ok") {
    await logEvent({ type: "signed_out", status: "info", message: "Signed out.", actorId: state.user.id });
  }
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  // 303 turns the POST into a GET of the login page. Clear-Site-Data asks the browser to drop its
  // saved copies of this site's pages, so Back cannot show the signed-out account's screens (Mo, 1 Jan).
  const res = NextResponse.redirect(login, 303);
  res.headers.set("Clear-Site-Data", '"cache"');
  res.headers.set("Cache-Control", "no-store");
  return res;
}

/** Opening the URL directly does nothing harmful: it just goes home. */
export function GET(request: NextRequest) {
  return NextResponse.redirect(new URL("/", request.url), 303);
}
