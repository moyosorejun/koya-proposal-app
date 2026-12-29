// Was the email sent or not? (D7, E29, E39)
// - "failed": the error happened before the message was handed over (login refused,
//   server unreachable, address refused). Nothing was sent; Retry is safe.
// - "uncertain": the connection broke or timed out while or after the message was
//   being sent. It may have arrived. Retry needs a human check of the Sent folder.

export type SendOutcome = "failed" | "uncertain";

// SMTP steps before the message body is sent (nodemailer puts the step in err.command).
const BEFORE_DATA = /^(CONN|EHLO|HELO|STARTTLS|AUTH|MAIL|RCPT)/i;
const PRE_SEND_CODES = new Set(["EAUTH", "ECONNREFUSED", "EDNS", "EENVELOPE", "ENOTFOUND", "EAI_AGAIN", "ETLS", "EMESSAGE"]);

export function classifySmtpError(err: unknown): { outcome: SendOutcome; code: string; retryable: boolean } {
  const e = (err ?? {}) as { code?: unknown; command?: unknown; responseCode?: unknown };
  const code = typeof e.code === "string" ? e.code : "UNKNOWN";
  const command = typeof e.command === "string" ? e.command : "";
  const responseCode = typeof e.responseCode === "number" ? e.responseCode : undefined;
  const label = responseCode ? `${code}_${responseCode}` : code;

  // Refused before the message body: nothing went out.
  if (PRE_SEND_CODES.has(code) || BEFORE_DATA.test(command)) {
    // SMTP 4xx = try again later; 5xx (e.g. 535 bad login) = permanent.
    const retryable = code === "ECONNREFUSED" || code === "EAI_AGAIN" || (responseCode !== undefined && responseCode >= 400 && responseCode < 500);
    return { outcome: "failed", code: label, retryable };
  }

  // A definite rejection of the message itself (a reply code at DATA) also means not sent.
  if (responseCode !== undefined && responseCode >= 400) {
    return { outcome: "failed", code: label, retryable: responseCode < 500 };
  }

  // Timeouts and dropped connections during or after DATA, or unknown: it may have gone.
  return { outcome: "uncertain", code: label, retryable: false };
}
