// Sends one email through Gmail SMTP (koyaops@gmail.com, app password: server only).
// Retries only when nothing was sent and a retry can help (D7): a timeout after the
// message was handed over is never retried automatically.
import "server-only";
import nodemailer from "nodemailer";
import { mailEnv } from "@/lib/env";
import { withRetry, RetryError } from "@/lib/retry";
import { classifySmtpError, type SendOutcome } from "./smtp-errors";

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Replies go to this address (the salesperson who owns the proposal), not the shared koyaops inbox. */
  replyTo?: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
};

export type MailResult =
  | { ok: true; messageId: string; attempts: number }
  | { ok: false; outcome: SendOutcome; code: string; attempts: number; message: string };

/**
 * Checked BEFORE a send claims the proposal, so a missing setting never leaves a half-started send.
 * `override`: the test inbox every client email goes to while CLIENT_EMAIL_OVERRIDE is set (D56).
 * Never returns the password.
 */
export function mailSettings(): { configured: true; override: string | null } | { configured: false; override: null } {
  try {
    const env = mailEnv();
    return { configured: true, override: env.CLIENT_EMAIL_OVERRIDE ?? null };
  } catch {
    return { configured: false, override: null };
  }
}

export async function sendMail(msg: MailMessage): Promise<MailResult> {
  let env: ReturnType<typeof mailEnv>;
  try {
    env = mailEnv();
  } catch {
    return { ok: false, outcome: "failed", code: "not_configured", attempts: 0, message: "Email is not configured on the server (GMAIL_USER or GMAIL_APP_PASSWORD missing). Nothing was sent." };
  }

  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD },
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  });

  try {
    const { value, attempts } = await withRetry(
      () =>
        transport.sendMail({
          from: `"Koya Talent" <${env.GMAIL_USER}>`,
          to: msg.to,
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
          replyTo: msg.replyTo,
          attachments: msg.attachments,
        }),
      { retries: 2, isRetryable: (err) => classifySmtpError(err).retryable },
    );
    return { ok: true, messageId: value.messageId, attempts };
  } catch (err) {
    const inner = err instanceof RetryError ? err.lastError : err;
    const attempts = err instanceof RetryError ? err.attempts : 1;
    const { outcome, code } = classifySmtpError(inner);
    const message =
      outcome === "uncertain"
        ? `The email server stopped responding while sending (${code}). The email may have been sent: check the koyaops Sent folder before retrying.`
        : `The email server refused the message before sending (${code}). Nothing was sent. Retry is safe.`;
    return { ok: false, outcome, code, attempts, message };
  } finally {
    transport.close();
  }
}
