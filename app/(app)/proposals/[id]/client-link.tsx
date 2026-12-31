"use client";

import { useActionState, useCallback, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { clientLinkAction } from "../actions";
import { idle, useActionToast } from "./use-action-toast";

type LinkState = "active" | "revoked" | "expired";
type LinkOp = "revoke" | "restore" | "extend";

function OpForm({
  action,
  proposalId,
  op,
  label,
  variant,
  pending,
}: {
  action: (formData: FormData) => void;
  proposalId: string;
  op: LinkOp;
  label: string;
  variant: "secondary" | "danger";
  pending: boolean;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="proposalId" value={proposalId} />
      <input type="hidden" name="op" value={op} />
      <Button type="submit" size="sm" variant={variant} pending={pending} pendingLabel="Saving...">
        {label}
      </Button>
    </form>
  );
}

/** Revoke, restore or extend the client link (A12, A25, E33). Every change is logged. */
export function ClientLink({
  proposalId,
  state: linkState,
  until,
  canManage,
}: {
  proposalId: string;
  state: LinkState;
  /** "28 January 2027" */
  until: string | null;
  /** null = may change it; a string says why not. */
  canManage: string | null;
}) {
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState(clientLinkAction, idle);
  const close = useCallback(() => setConfirming(false), []);
  useActionToast(state, close);

  const op = (name: LinkOp, label: string, variant: "secondary" | "danger" = "secondary") => (
    <OpForm action={action} proposalId={proposalId} op={name} label={label} variant={variant} pending={pending} />
  );

  return (
    <>
      <p className="text-soft">
        {linkState === "revoked"
          ? "Revoked: the client sees “This link is no longer active” and nothing of the proposal."
          : linkState === "expired"
            ? `Expired${until ? ` on ${until}` : ""}: the client sees a notice naming the salesperson, not the proposal.`
            : `Active until ${until ?? "30 days after sending"}.`}
      </p>
      {canManage === null ? (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {linkState === "revoked" ? (
            op("restore", "Restore link")
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setConfirming(true)}>
              Revoke link
            </Button>
          )}
          {op("extend", "Extend 30 days")}
        </div>
      ) : (
        <p className="mt-2 text-[12.5px] text-faint">{canManage}</p>
      )}
      <Dialog
        open={confirming}
        onClose={() => !pending && close()}
        title="Revoke the client link?"
        description="The client will see “This link is no longer active” instead of the proposal. The PDF they already received is not affected. You can restore the link later."
        actions={
          <>
            <Button variant="secondary" onClick={close} disabled={pending}>
              Cancel
            </Button>
            {op("revoke", "Revoke link", "danger")}
          </>
        }
      />
    </>
  );
}
