import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PROPOSAL_STATUSES, STATUS_DISPLAY } from "@/lib/status";
import { Button } from "./button";
import { EmptyState } from "./empty-state";
import { Field } from "./field";
import { JourneyRail } from "./journey-rail";
import { StatusChip } from "./status-chip";

// Server-rendered HTML is enough to check the accessibility wiring, with no browser needed.
const html = (node: React.ReactElement) => renderToStaticMarkup(node);

describe("Button", () => {
  it("a disabled reason disables the button and is linked to it", () => {
    const out = html(<Button disabledReason="Send is locked until an approver signs off">Send</Button>);
    expect(out).toContain(" disabled=\"\"");
    expect(out).toContain("Send is locked until an approver signs off");
    const describedBy = out.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(describedBy).toBeTruthy();
    expect(out).toContain(`id="${describedBy}"`);
  });

  it("without a reason it is enabled and has no description", () => {
    const out = html(<Button>Send</Button>);
    expect(out).not.toContain(" disabled=\"\"");
    expect(out).not.toContain("aria-describedby");
  });

  it("pending shows the pending label and disables the button", () => {
    const out = html(
      <Button pending pendingLabel="Sending...">
        Send
      </Button>,
    );
    expect(out).toContain("Sending...");
    expect(out).toContain(" disabled=\"\"");
    expect(out).toContain('aria-busy="true"');
  });

  it("defaults to type=button so it never submits a form by accident", () => {
    expect(html(<Button>Go</Button>)).toContain('type="button"');
  });
});

describe("StatusChip", () => {
  it.each(PROPOSAL_STATUSES)("%s shows its text label", (status) => {
    expect(html(<StatusChip status={status} />)).toContain(STATUS_DISPLAY[status].label);
  });

  it("only generating and sending have the pulsing dot", () => {
    for (const status of PROPOSAL_STATUSES) {
      const pulsing = html(<StatusChip status={status} />).includes("data-pulse");
      expect(pulsing).toBe(status === "generating" || status === "sending");
    }
  });

  it("in_review with an open comment reads Changes requested", () => {
    expect(html(<StatusChip status="in_review" changesRequested />)).toContain("Changes requested");
  });

  it("an uncertain send failure says it may have been sent", () => {
    expect(html(<StatusChip status="send_failed" uncertain />)).toContain("May have been sent");
    expect(html(<StatusChip status="sent" uncertain />)).not.toContain("May have been sent");
  });

  it("shows the context line under the chip", () => {
    expect(html(<StatusChip status="in_review" detail="2 gaps to fill" />)).toContain("2 gaps to fill");
  });
});

describe("Field", () => {
  it("ties the label to the input", () => {
    const out = html(<Field label="Client email" name="client_email" />);
    const id = out.match(/<input[^>]*id="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(out).toContain(`for="${id}"`);
  });

  it("an error marks the input invalid and is announced with it", () => {
    const out = html(<Field label="Client email" name="client_email" error="Enter a valid email address." />);
    expect(out).toContain('aria-invalid="true"');
    const describedBy = out.match(/aria-describedby="([^"]+)"/)?.[1] ?? "";
    expect(describedBy).toMatch(/-error/);
    expect(out).toContain("Enter a valid email address.");
  });

  it("shows the character count only near the limit", () => {
    expect(html(<Field label="Notes" name="notes" limit={100} defaultValue={"a".repeat(50)} />)).not.toContain("/ 100");
    expect(html(<Field label="Notes" name="notes" limit={100} defaultValue={"a".repeat(85)} />)).toContain("85 / 100");
  });

  it("does not set a hard maxlength (going over is shown, then refused by the server)", () => {
    expect(html(<Field label="Notes" name="notes" limit={100} defaultValue={"a".repeat(120)} />)).not.toContain("maxlength");
  });

  it("renders a text area when multiline", () => {
    expect(html(<Field multiline label="Scope" name="project_scope" />)).toContain("<textarea");
  });
});

describe("EmptyState and JourneyRail", () => {
  it("EmptyState renders its title, text and action", () => {
    const out = html(
      <EmptyState title="No proposals yet" action={<button type="button">New proposal</button>}>
        Proposals appear here.
      </EmptyState>,
    );
    expect(out).toContain("No proposals yet");
    expect(out).toContain("Proposals appear here.");
    expect(out).toContain("New proposal");
  });

  it("JourneyRail describes its progress in words", () => {
    const out = html(<JourneyRail status="send_failed" />);
    expect(out).toContain("Sent failed");
    expect(out).toContain("Draft done");
  });
});
