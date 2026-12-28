// Phase 0 check: can the app send email through Gmail SMTP?
// Run: node --env-file=.env.local scripts/test-email.mjs
import nodemailer from "nodemailer";

if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
  console.error("FAILED: GMAIL_USER or GMAIL_APP_PASSWORD is missing from .env.local");
  process.exit(1);
}

const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
});

try {
  const info = await transporter.sendMail({
    from: `"Koya Talent" <${process.env.GMAIL_USER}>`,
    to: "moyosorejun@gmail.com",
    subject: "Week 3 test: email sending works",
    text: "If you can read this, the proposal app can send email.",
  });
  console.log("SENT. Message id:", info.messageId);
} catch (err) {
  console.error("FAILED:", err.code, "-", err.message);
  process.exit(1);
}
