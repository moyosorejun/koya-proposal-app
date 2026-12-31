"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAuthState } from "@/lib/auth";
import { logEvent } from "@/lib/events";

export async function signOut() {
  // Signing out must still work if the profile cannot be read, so a failed lookup is ignored.
  const state = await getAuthState().catch(() => null);
  if (state?.status === "ok") {
    await logEvent({
      type: "signed_out",
      status: "info",
      message: "Signed out.",
      actorId: state.user.id,
    });
  }
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
