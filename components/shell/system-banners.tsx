// Full-width banners under the top bar on every signed-in page (08-ui-ux "Top bar", A22, D56):
// - red, while a TEST MODE failure is armed: everyone sees that the next matching step will fail on purpose;
// - teal, while the test inbox is on: every client email goes to the test address, not the typed one.
// Read on the server with the admin client. If the flags cannot be read the banner says so, because a
// silent banner could hide an armed failure.
import Link from "next/link";
import { BannerDock } from "@/components/shell/banner-dock";
import { AlertIcon } from "@/components/ui/icons";
import { getAuthState } from "@/lib/auth";
import { mailSettings } from "@/lib/email/send";
import { createAdminClient } from "@/lib/supabase/admin";
import { armedFlags, TEST_KIND_LABELS, type ArmedFlag } from "@/lib/test-mode";
import { viewerTimeZone } from "@/lib/time-zone-server";

export async function SystemBanners() {
  const state = await getAuthState().catch(() => null);
  if (state?.status !== "ok") return null;
  const isAdmin = state.user.isAdmin;

  let flags: ArmedFlag[] | null;
  try {
    flags = await armedFlags(createAdminClient());
  } catch {
    flags = null;
  }
  const inbox = mailSettings();
  const timeZone = await viewerTimeZone();

  return (
    <>
      {(flags === null || flags.length > 0) && (
        <BannerDock>
          {flags === null && (
            <Banner tone="bad" label="TEST MODE status unknown">
              The app could not check whether a TEST MODE failure is armed. {isAdmin ? <HealthLink /> : "Tell an admin."}
            </Banner>
          )}
          {flags?.map((f) => (
            <Banner key={f.id} tone="bad" label="TEST MODE">
              {TEST_KIND_LABELS[f.failure_kind].title}: the next {TEST_KIND_LABELS[f.failure_kind].next} will fail on purpose. Ends by{" "}
              {new Date(f.expires_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone })} or after one use.{" "}
              {isAdmin && <HealthLink />}
            </Banner>
          ))}
        </BannerDock>
      )}
      {inbox.override && (
        <Banner tone="tint" label="Test inbox on">
          Client emails go to {inbox.override}, not the address on the proposal.
        </Banner>
      )}
    </>
  );
}

function HealthLink() {
  return (
    <Link href="/admin/health" className="font-semibold underline underline-offset-2">
      Open Health
    </Link>
  );
}

function Banner({ tone, label, children }: { tone: "bad" | "tint"; label: string; children: React.ReactNode }) {
  return (
    <div
      role="status"
      className={
        tone === "bad"
          ? "flex items-start gap-2 border-b border-bad-ink/30 bg-bad px-4 py-2.5 text-[13.5px] text-bad-ink md:px-8"
          : "flex items-start gap-2 border-b border-primary/20 bg-tint px-4 py-2.5 text-[13.5px] text-primary-ink md:px-8"
      }
    >
      <AlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        <strong className="mr-1.5 font-bold uppercase tracking-wide">{label}</strong>
        {children}
      </p>
    </div>
  );
}
