"use client";

import { useCallback, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { CheckIcon, ExternalIcon, MessageIcon, RotateIcon, SendIcon, ZapIcon } from "@/components/ui/icons";
import { useElapsedSeconds } from "@/components/ui/use-elapsed";
import { addReason, commentHasSubstance, hasReason, QUICK_REASONS } from "@/lib/proposal/comment-reasons";
import type { ProposalStatus } from "@/lib/status";
import { approveAction, generateAction, recoverDraftAction, requestChangesAction, sendAction, submitAction } from "../actions";
import { useToastAction } from "./use-action-toast";

export type Reasons = {
  generate: string | null;
  submit: string | null;
  approve: string | null;
  requestChanges: string | null;
  send: string | null;
};

/** `testInbox`: the server sends to this address instead of `to` while the test inbox is on (D56). */
export type SendPreview = { to: string; subject: string; linkPreview: string; pdfName: string; uncertain: boolean; testInbox: string | null };

type Props = {
  proposalId: string;
  status: ProposalStatus;
  isOwner: boolean;
  isApprover: boolean;
  reasons: Reasons;
  send: SendPreview;
  /** The id of the "Next step" note in the rail, which explains a disabled button (08). */
  reasonId: string;
  /** The client page, once sent. */
  clientHref: string | null;
  /** Fingerprint of the sections as rendered on this page: Approve signs off exactly this text. */
  reviewedFingerprint: string;
  /** The last generation failed after Claude finished (save failed): its answer can be recovered for free. */
  recoverable: boolean;
};

function Hidden({ id }: { id: string }) {
  return <input type="hidden" name="proposalId" value={id} />;
}

function GenerateButton({ proposalId, reason, retry, reasonId }: { proposalId: string; reason: string | null; retry: boolean; reasonId: string }) {
  const [, action, pending] = useToastAction(generateAction);
  const seconds = useElapsedSeconds(pending);
  return (
    <form action={action}>
      <Hidden id={proposalId} />
      <Button type="submit" disabledReason={reason} reasonId={reasonId} pending={pending} pendingLabel={`Generating... ${seconds}s`} icon={retry ? <RotateIcon /> : <ZapIcon />}>
        {retry ? "Retry generation" : "Generate draft"}
      </Button>
    </form>
  );
}

/**
 * Recover draft (free) beside Retry generation (a new paid call). While either one runs, the other is
 * locked, so a second Claude call can never start during a recovery (side-panel finding 3). The server
 * claim refuses the overlap too; this keeps the button from inviting it.
 */
function RecoverOrRetry({ proposalId, reason, reasonId }: { proposalId: string; reason: string | null; reasonId: string }) {
  const [, generate, generating] = useToastAction(generateAction);
  const [, recover, recovering] = useToastAction(recoverDraftAction);
  const seconds = useElapsedSeconds(generating);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <form action={generate}>
        <Hidden id={proposalId} />
        <Button
          type="submit"
          variant="secondary"
          disabledReason={reason ?? (recovering ? "Wait for the recovery to finish." : null)}
          reasonId={reasonId}
          pending={generating}
          pendingLabel={`Generating... ${seconds}s`}
          icon={<RotateIcon />}
        >
          Retry generation
        </Button>
      </form>
      <form action={recover}>
        <Hidden id={proposalId} />
        <Button
          type="submit"
          disabledReason={reason ?? (generating ? "A new draft is being generated." : null)}
          reasonId={reasonId}
          pending={recovering}
          pendingLabel="Recovering..."
          icon={<RotateIcon />}
        >
          Recover draft
        </Button>
      </form>
    </div>
  );
}

/**
 * Approve signs off the text the approver opened the page with. If the page refreshes with different
 * text (the salesperson edited while it waited), Approve locks until the page is reloaded and read,
 * so nobody approves words they never saw. The server also refuses a fingerprint that no longer
 * matches the saved text (D7).
 */
function ApproveButton({ proposalId, reason, reasonId, fingerprint }: { proposalId: string; reason: string | null; reasonId: string; fingerprint: string }) {
  const [seen] = useState(fingerprint);
  const changed = seen !== fingerprint;
  return (
    <>
      {changed && (
        <Button variant="secondary" onClick={() => window.location.reload()} icon={<RotateIcon />}>
          Text changed: reload to read it
        </Button>
      )}
      <SimpleAction
        proposalId={proposalId}
        reason={reason ?? (changed ? "The proposal text changed while this page was open. Reload and read it before approving." : null)}
        reasonId={reasonId}
        label="Approve"
        pendingLabel="Approving..."
        run={approveAction}
        icon={<CheckIcon />}
        fields={{ reviewedFingerprint: seen }}
      />
    </>
  );
}

function SimpleAction({
  proposalId,
  reason,
  reasonId,
  label,
  pendingLabel,
  run,
  icon,
  fields,
}: {
  proposalId: string;
  reason: string | null;
  reasonId: string;
  label: string;
  pendingLabel: string;
  run: typeof submitAction;
  icon?: React.ReactNode;
  /** Extra hidden values posted with the action (Approve sends the fingerprint of the text on screen). */
  fields?: Record<string, string>;
}) {
  const [, action, pending] = useToastAction(run);
  return (
    <form action={action}>
      <Hidden id={proposalId} />
      {Object.entries(fields ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Button type="submit" disabledReason={reason} reasonId={reasonId} pending={pending} pendingLabel={pendingLabel} icon={icon}>
        {label}
      </Button>
    </form>
  );
}


function RequestChanges({ proposalId, reason, reasonId }: { proposalId: string; reason: string | null; reasonId: string }) {
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    setComment("");
  }, []);
  const [state, action, pending] = useToastAction(requestChangesAction, close);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} disabledReason={reason} reasonId={reasonId} icon={<MessageIcon />}>
        Request changes
      </Button>
      <Dialog
        open={open}
        onClose={() => !pending && setOpen(false)}
        title="Request changes"
        description="The proposal goes back to the salesperson with your comment. Say what to change and why."
      >
        <form ref={formRef} action={action} className="flex flex-col gap-4">
          <Hidden id={proposalId} />
          <div className="flex flex-wrap gap-2" role="group" aria-label="Start from a common reason">
            {QUICK_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                disabled={pending}
                aria-pressed={hasReason(comment, r)}
                onClick={() => {
                  const next = addReason(comment, r);
                  setComment(next);
                  // Back to the comment box with the cursor at the end, ready to say what to change.
                  requestAnimationFrame(() => {
                    const box = formRef.current?.querySelector<HTMLTextAreaElement>("textarea[name=comment]");
                    if (!box) return;
                    box.focus();
                    box.setSelectionRange(next.length, next.length);
                  });
                }}
                className="rounded-full border border-line-strong px-3 py-1 text-[13px] font-medium text-soft hover:border-field hover:text-ink aria-pressed:border-primary aria-pressed:bg-tint aria-pressed:text-primary"
              >
                {r}
              </button>
            ))}
          </div>
          <Field
            multiline
            name="comment"
            label="What needs to change?"
            limit={2000}
            rows={5}
            required
            readOnly={pending}
            value={comment}
            // The dialog opens with the cursor here, not on the first quick reason, so typing straight away is never lost.
            data-autofocus
            onChange={(e) => setComment(e.target.value)}
            placeholder="Our standard fee for operations roles is 15%, not 18%. Make clear the replacement applies once per role."
          />
          {state.ok === false && !pending && (
            <p role="alert" className="text-sm font-medium text-bad-ink">
              {state.message}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" pending={pending} pendingLabel="Sending back..." disabledReason={commentHasSubstance(comment) ? null : "Say what needs to change. A quick reason on its own is not enough."}>
              Send back with comment
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

function SendDialog({ proposalId, reason, reasonId, preview, retry }: { proposalId: string; reason: string | null; reasonId: string; preview: SendPreview; retry: boolean }) {
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const [state, action, pending] = useToastAction(sendAction, close);
  const blocked = preview.uncertain && !checked;
  return (
    <>
      <Button onClick={() => setOpen(true)} disabledReason={reason} reasonId={reasonId} icon={retry ? <RotateIcon /> : <SendIcon />}>
        {retry ? "Retry send" : "Send to client"}
      </Button>
      <Dialog
        open={open}
        onClose={() => !pending && setOpen(false)}
        title={retry ? "Retry sending" : "Send to the client"}
        description="Check the details. The email uses the Koya client template, with the PDF attached."
      >
        <form action={action} className="flex flex-col gap-4">
          <Hidden id={proposalId} />
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-control bg-page p-4 text-sm">
            <dt className="font-semibold text-ink">To</dt>
            <dd className="break-all text-soft">
              {preview.testInbox ? (
                <>
                  <span className="font-semibold text-primary-ink">Test inbox on: this goes to {preview.testInbox}</span>
                  {preview.to.trim().toLowerCase() !== preview.testInbox.trim().toLowerCase() && <span className="block text-faint">Not to {preview.to}</span>}
                </>
              ) : (
                preview.to
              )}
            </dd>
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
          {state.ok === false && !pending && (
            <p role="alert" className="text-sm font-medium text-bad-ink">
              {state.message}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-3">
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

/**
 * The main actions for this person and status, in the editor's top bar (08 "Primary action by role
 * and status"). A blocked action stays visible but disabled, and the "Next step" note says why.
 * Actions this person can never take here are not shown at all.
 */
export function ActionsPanel({ proposalId, status, isOwner, isApprover, reasons, send, reasonId, clientHref, reviewedFingerprint, recoverable }: Props) {
  const mayAct = isOwner || isApprover;
  if (status === "draft" || status === "generation_failed" || status === "generating") {
    if (!mayAct) return null;
    // A19 / E40: Claude's answer was written but not saved. Recovering it is free; Retry pays for a new draft.
    if (status === "generation_failed" && recoverable) {
      return <RecoverOrRetry proposalId={proposalId} reason={reasons.generate} reasonId={reasonId} />;
    }
    return <GenerateButton proposalId={proposalId} reason={reasons.generate} reasonId={reasonId} retry={status === "generation_failed"} />;
  }
  if (status === "in_review") {
    if (!isOwner) return null;
    return <SimpleAction proposalId={proposalId} reason={reasons.submit} reasonId={reasonId} label="Submit for approval" pendingLabel="Submitting..." run={submitAction} icon={<CheckIcon />} />;
  }
  if (status === "pending_approval") {
    if (!isApprover || isOwner) return null;
    return (
      <div className="flex flex-wrap items-center gap-2">
        <RequestChanges proposalId={proposalId} reason={reasons.requestChanges} reasonId={reasonId} />
        <ApproveButton proposalId={proposalId} reason={reasons.approve} reasonId={reasonId} fingerprint={reviewedFingerprint} />
      </div>
    );
  }
  if (status === "approved" || status === "send_failed" || status === "sending") {
    if (!mayAct) return null;
    return <SendDialog proposalId={proposalId} reason={reasons.send} reasonId={reasonId} preview={send} retry={status === "send_failed"} />;
  }
  if (status === "sent" && clientHref) {
    return (
      <ButtonLink href={clientHref} variant="secondary" target="_blank" rel="noopener">
        <ExternalIcon /> Client page
      </ButtonLink>
    );
  }
  return null;
}
