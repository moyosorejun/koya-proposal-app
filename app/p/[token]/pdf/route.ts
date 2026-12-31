// Download PDF on the client page (R7, D32). Same token rules as the page: only sent,
// not revoked, not expired proposals. Read-only; does not count as a view.
import { loadClientView } from "@/lib/proposal/client-view";
import { formatCallDate } from "@/lib/proposal/placeholders";
import type { SectionKey } from "@/lib/proposal/sections";
import { pdfFilename, renderProposalPdf } from "@/lib/pdf/proposal-pdf";
import { logEvent } from "@/lib/events";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // A database or settings failure is a friendly "try again" for the client, never a raw 500 (row 15).
  let view: Awaited<ReturnType<typeof loadClientView>>;
  try {
    view = await loadClientView(createAdminClient(), token);
  } catch (err) {
    console.error(`[pdf] client PDF could not be loaded: ${err instanceof Error ? err.message : String(err)}`);
    return unavailable();
  }
  if (view.kind !== "ok") {
    return new Response("This proposal is not available.", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  const p = view.proposal;
  try {
    const pdf = await renderProposalPdf({
      clientName: p.client_name,
      companyName: p.company_name,
      salespersonName: p.salesperson_name,
      callDate: formatCallDate(p.date_of_call),
      approvedOn: p.approved_at ? formatCallDate(p.approved_at.slice(0, 10)) : null,
      sections: Object.fromEntries(view.sections.map((s) => [s.key, s.content])) as Record<SectionKey, string>,
    });
    const filename = pdfFilename(p.company_name);
    return new Response(new Uint8Array(pdf), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${filename}"`,
        "cache-control": "private, no-store",
        "x-robots-tag": "noindex",
      },
    });
  } catch (err) {
    await logEvent({ type: "pdf_download_failed", status: "error", message: "The client could not download the PDF.", proposalId: p.id, detail: { error: err } });
    return unavailable();
  }
}

function unavailable() {
  return new Response("The PDF cannot be downloaded right now. Please try again in a minute, or reply to the email you received.", {
    status: 503,
    headers: { "content-type": "text/plain; charset=utf-8", "retry-after": "60", "cache-control": "no-store" },
  });
}
