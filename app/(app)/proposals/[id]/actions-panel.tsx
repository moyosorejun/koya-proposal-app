"use client";

import { useActionState, useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { useElapsedSeconds } from "@/components/ui/use-elapsed";
import type { ProposalStatus } from "@/lib/status";
import { approveAction, generateAction, requestChangesAction, sendAction, submitAction } from "../actions";
import { idle, useActionToast } from "./use-action-toast";

export type Reasons = {
  generate: string | null;
  submit: string | null;
  approve: string | null;
  requestChanges: string | null;
  send: string | null;
};

export type SendPreview = { to: string; subject: string; linkPreview: string; pdfName: string; uncertain: boolean };

type Props = {
  proposalId: string;
  status: ProposalStatus;
  isOwner: boolean;
  isApprover: boolean;
  reasons: Reasons;
  send: SendPreview;
};

function Hidden({ id }: { id: string }) {
  return <input type="hidden" name="proposalId" value={id} />;
}

function GenerateButton({ proposalId, reason, retry }: { proposalId: string; reason: string | null; retry: boolean }) {
  const [state, action, pending] = useActionState(generateAction, idle);
  useActionToast(state);
  const seconds = useElapsedSeconds(pending);
  return (
    <form action={action}>
      <Hidden id={proposalId} />
      <Button type="submit" fullWidth disabledReason={reason} pending={pending} pendingLabel={`Generating... ${seconds}s`}>
        {retry ? "Retry generation" : "Generate draft"}
      </Button>
    </form>
  );
}

function SimpleAction({
  proposalId,
  reason,
  label,
  pendingLabel,
  run,
  variant = "primary",
}: {
  proposalId: string;
  reason: string | null;
  label: string;
  pendingLabel: string;
  run: typeof submitAction;
  variant?: "primary" | "secondary";
}) {
  const [state, action, pending] = useActionState(run, idle);
  useActionToast(state);
  return (
    <form action={action}>
      <Hidden id={proposalId} />
      <Button type="submit" variant={variant} fullWidth disabledReason={reason} pending={pending} pendingLabel={pendingLabel}>
        {label}
      </Button>
    </form>
  );
}

function RequestChanges({ proposalId, reason }: { proposalId: string; reason: string | null }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(requestChangesAction, idle);
  const close = useCallback(() => setOpen(false), []);
  useActionToast(state, close);
  return (
    <>
      <Button variant="secondary" fullWidth onClick={() => setOpen(true)} disabledReason={reason}>
        Request changes
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Request changes"
        description="The proposal goes back to the salesperson with your comment. A comment is required."
      >
        <form action={action} className="flex flex-col gap-4">
          <Hidden id={proposalId} />
          <Field multiline name="comment" label="What needs to change?" limit={2000} rows={4} required readOnly={pending} />
          {state.ok === false && !pending && <p className="text-sm font-medium text-bad-ink">{state.message}</p>}
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" pending={pending} pendingLabel="Sending back...">
              Request changes
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

function SendDialog({ proposalId, reason, preview, retry }: { proposalId: string; reason: string | null; preview: SendPreview; retry: boolean }) {
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState(false);
  const [state, action, pending] = useActionState(sendAction, idle);
  const close = useCallback(() => setOpen(false), []);
  useActionToast(state, close);
  const blocked = preview.uncertain && !checked;
  return (
    <>
      <Button fullWidth onClick={() => setOpen(true)} disabledReason={reason}>
        {retry ? "Retry send" : "Send to client"}
      </Button>
      <Dialog open={open} onClose={() => !pending && setOpen(false)} title={retry ? "Retry sending" : "Send to the client"} description="Check the details. The email uses the Koya client template, with the PDF attached.">
        <form action={action} className="flex flex-col gap-4">
          <Hidden id={proposalId} />
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-control bg-page p-4 text-sm">
            <dt className="font-semibold text-ink">To</dt>
            <dd className="break-all text-soft">{preview.to}</dd>
            <dt className="font-semibold text-ink">Subject</dt>
            <dd className="text-soft">{preview.subject}</dd>
            <dt className="font-semibold text-ink">Link</dt>
            <dd className="break-all text-soft">{preview.linkPreview}</dd>
            <dt className="font-semibold text-ink">PDF</dt>
            <dd className="text-soft">{preview.pdfName}</dd>
          </dl>
          {preview.uncertain && (
            // E39 / D7: the last attempt may have gone through.
            <label className="flex items-start gap-3 rounded-control bg-sun-tint p-3 text-sm font-medium text-sun-ink">
              <input type="checkbox" name="confirmNotSent" value="yes" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-1 size-4 accent-primary" />
              I checked the koyaops Sent folder and it was not sent.
            </label>
          )}
          {state.ok === false && !pending && <p className="text-sm font-medium text-bad-ink">{state.message}</p>}
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" pending={pending} pendingLabel="Sending..." disabledReason={blocked ? "Tick the box first." : null}>
              Send email
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

/** The primary action for this user and status (08 "Primary action by role and status"). */
export function ActionsPanel({ proposalId, status, isOwner, isApprover, reasons, send }: Props) {
  if (status === "draft" || status === "generation_failed" || status === "generating") {
    return <GenerateButton proposalId={proposalId} reason={reasons.generate} retry={status === "generation_failed"} />;
  }
  if (status === "in_review") {
    return isOwner ? (
      <SimpleAction proposalId={proposalId} reason={reasons.submit} label="Submit for approval" pendingLabel="Submitting..." run={submitAction} />
    ) : (
      <p className="text-sm text-soft">Waiting for the salesperson to finish and submit it.</p>
    );
  }
  if (status === "pending_approval") {
    if (!isApprover || isOwner) {
      return (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-soft">Waiting for an approver. Editing now sends it back to review.</p>
          {isApprover && <Button fullWidth disabledReason={reasons.approve}>Approve</Button>}
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-3">
        <SimpleAction proposalId={proposalId} reason={reasons.approve} label="Approve" pendingLabel="Approving..." run={approveAction} />
        <RequestChanges proposalId={proposalId} reason={reasons.requestChanges} />
      </div>
    );
  }
  if (status === "approved" || status === "send_failed" || status === "sending") {
    return <SendDialog proposalId={proposalId} reason={reasons.send} preview={send} retry={status === "send_failed"} />;
  }
  return null;
}
