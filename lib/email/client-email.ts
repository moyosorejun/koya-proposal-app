// The client email, from docs/brief/assets/client-email-template.md (R7).

export type ClientEmailInput = {
  clientName: string;
  companyName: string;
  salespersonName: string;
  proposalLink: string;
};

export function clientEmailSubject(i: ClientEmailInput): string {
  return `Proposal for ${i.companyName}`;
}

export function clientEmailText(i: ClientEmailInput): string {
  return [
    `Hi ${i.clientName},`,
    "",
    "Thanks again for taking the time to speak with us. Based on our conversation, we have put together a customized proposal for your review.",
    "",
    `You can view the proposal here: ${i.proposalLink}`,
    "",
    "This document outlines the project scope, timeline, pricing details, and recommended approach.",
    "",
    "If you have any questions or would like to make adjustments, feel free to reach out. We are happy to iterate with you.",
    "",
    "Looking forward to hearing your thoughts.",
    "",
    "Best regards,",
    "",
    i.salespersonName,
    "",
    "Koya Talent",
  ].join("\n");
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The same words as the text version, with the link as a button. Every value is escaped. */
export function clientEmailHtml(i: ClientEmailInput): string {
  const p = (s: string) => `<p style="margin:0 0 16px">${s}</p>`;
  const link = escapeHtml(i.proposalLink);
  return `<!doctype html><html><body style="margin:0;background:#F6F7FB;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#0E1A3D;font-size:15px;line-height:1.5">
<div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E4E7F0;border-radius:16px;padding:32px">
${p(`Hi ${escapeHtml(i.clientName)},`)}
${p("Thanks again for taking the time to speak with us. Based on our conversation, we have put together a customized proposal for your review.")}
<p style="margin:0 0 8px">You can view the proposal here:</p>
<p style="margin:0 0 16px"><a href="${link}" style="display:inline-block;background:#2648E8;color:#FFFFFF;text-decoration:none;font-weight:bold;padding:10px 18px;border-radius:10px">View your proposal</a></p>
<p style="margin:0 0 16px;font-size:13px;color:#4A5578">Or copy this link: <a href="${link}" style="color:#1B37C2">${link}</a></p>
${p("This document outlines the project scope, timeline, pricing details, and recommended approach.")}
${p("If you have any questions or would like to make adjustments, feel free to reach out. We are happy to iterate with you.")}
${p("Looking forward to hearing your thoughts.")}
${p(`Best regards,<br><br>${escapeHtml(i.salespersonName)}<br><br>Koya Talent`)}
</div></body></html>`;
}
