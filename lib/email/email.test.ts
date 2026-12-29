import { describe, expect, it } from "vitest";
import { clientEmailHtml, clientEmailSubject, clientEmailText } from "./client-email";
import { classifySmtpError } from "./smtp-errors";

const input = {
  clientName: "Ada <Obi>",
  companyName: "Brightpath",
  salespersonName: "Sam Sales",
  proposalLink: "https://example.com/p/abc",
};

describe("client email (R7)", () => {
  it("follows the template: subject, greeting, link, signature", () => {
    expect(clientEmailSubject(input)).toBe("Proposal for Brightpath");
    const text = clientEmailText(input);
    expect(text.startsWith("Hi Ada <Obi>,")).toBe(true);
    expect(text).toContain("You can view the proposal here: https://example.com/p/abc");
    expect(text.trim().endsWith("Sam Sales\n\nKoya Talent")).toBe(true);
  });

  it("escapes names in the HTML version", () => {
    const html = clientEmailHtml(input);
    expect(html).toContain("Hi Ada &lt;Obi&gt;,");
    expect(html).not.toContain("<Obi>");
  });
});

describe("classifySmtpError (D7, E29, E39)", () => {
  it("a refused login is failed, not retried", () => {
    expect(classifySmtpError({ code: "EAUTH", responseCode: 535, command: "AUTH PLAIN" })).toEqual({
      outcome: "failed",
      code: "EAUTH_535",
      retryable: false,
    });
  });

  it("an unreachable server is failed and may be retried", () => {
    expect(classifySmtpError({ code: "ECONNREFUSED" })).toMatchObject({ outcome: "failed", retryable: true });
  });

  it("a temporary refusal before the body is failed and retryable", () => {
    expect(classifySmtpError({ code: "EENVELOPE", responseCode: 421, command: "RCPT TO" })).toMatchObject({ outcome: "failed", retryable: true });
  });

  it("a timeout while sending the body is uncertain and never auto-retried", () => {
    expect(classifySmtpError({ code: "ETIMEDOUT", command: "DATA" })).toEqual({ outcome: "uncertain", code: "ETIMEDOUT", retryable: false });
  });

  it("a dropped connection with no step known is uncertain", () => {
    expect(classifySmtpError({ code: "ECONNRESET" })).toMatchObject({ outcome: "uncertain" });
    expect(classifySmtpError(undefined)).toMatchObject({ outcome: "uncertain" });
  });

  it("a rejection reply at DATA means not sent", () => {
    expect(classifySmtpError({ code: "EMESSAGE", responseCode: 552, command: "DATA" })).toMatchObject({ outcome: "failed", retryable: false });
  });
});
