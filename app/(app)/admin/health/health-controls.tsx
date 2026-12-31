"use client";

import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { RotateIcon, ZapIcon } from "@/components/ui/icons";
import type { TestKind } from "@/lib/test-mode";
import { idle, useToastAction } from "../../proposals/[id]/use-action-toast";
import { armTestModeAction, cancelTestModeAction, checkClaudeNowAction, runCheckNowAction } from "./actions";

/** Minutes and seconds until the flag expires, ticking each second; "expired" once past. */
function useCountdown(expiresAt: string | null): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!expiresAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [expiresAt]);
  if (!expiresAt) return null;
  const left = Math.max(0, Date.parse(expiresAt) - now);
  if (left === 0) return "expired";
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return `${m}:${String(s).padStart(2, "0")} left`;
}

export function TestModeSwitch({ kind, title, note, expiresAt, otherArmed }: { kind: TestKind; title: string; note: string; expiresAt: string | null; otherArmed: boolean }) {
  const [, arm, arming] = useToastAction(armTestModeAction);
  const [, cancel, cancelling] = useToastAction(cancelTestModeAction);
  const countdown = useCountdown(expiresAt);
  const armed = Boolean(expiresAt) && countdown !== "expired";

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3 last:border-b-0">
      <div className="min-w-0">
        <p className="text-[14px] font-semibold text-ink">{title}</p>
        <p className="text-[13px] text-soft">{note}</p>
      </div>
      {armed ? (
        <form action={cancel} className="flex items-center gap-2">
          <Chip tone="bad">Armed, {countdown}</Chip>
          <input type="hidden" name="kind" value={kind} />
          <Button type="submit" variant="secondary" size="sm" pending={cancelling} pendingLabel="Cancelling...">
            Cancel
          </Button>
        </form>
      ) : (
        <form action={arm}>
          <input type="hidden" name="kind" value={kind} />
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            pending={arming}
            pendingLabel="Arming..."
            disabledReason={otherArmed ? "Cancel the armed switch first: one forced failure at a time keeps the test readable." : null}
          >
            Arm
          </Button>
        </form>
      )}
    </li>
  );
}

export function RunCheckButton() {
  const [state, run, pending] = useToastAction(runCheckNowAction);
  // The result also stays under the button, so it can be read after the pop-up has gone (side-panel finding 10).
  return (
    <div className="flex flex-col items-start gap-2">
      <form action={run}>
        <Button type="submit" variant="secondary" size="sm" pending={pending} pendingLabel="Checking..." icon={<RotateIcon />}>
          Run check now
        </Button>
      </form>
      {state.ok !== null && !pending && (
        <p role="status" className={state.ok ? "text-[13px] font-medium text-mint-ink" : "text-[13px] font-medium text-bad-ink"}>
          {state.message}
        </p>
      )}
    </div>
  );
}

export function ClaudeCheckButton() {
  const [state, run, pending] = useActionState(checkClaudeNowAction, idle);
  return (
    <div className="flex flex-col items-start gap-2">
      <form action={run}>
        <Button type="submit" variant="secondary" size="sm" pending={pending} pendingLabel="Asking Claude..." icon={<ZapIcon />}>
          Check Claude now
        </Button>
      </form>
      {state.ok !== null && !pending && (
        <p role="status" className={state.ok ? "text-[13px] font-medium text-mint-ink" : "text-[13px] font-medium text-bad-ink"}>
          {state.message}
        </p>
      )}
    </div>
  );
}
