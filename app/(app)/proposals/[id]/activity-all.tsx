"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

/**
 * "See all N entries": the full activity log in a centred window you can scroll and close,
 * instead of unfolding a long list down the side panel (Mo, 1 Jan).
 */
export function ActivityAll({ count, children }: { count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-2 py-1 text-[15px] font-semibold text-primary hover:underline">
        See all {count} entries
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Activity"
        description={`Every step on this proposal, newest first (${count} entries).`}
        className="max-w-2xl"
        actions={<Button onClick={() => setOpen(false)}>Close</Button>}
      >
        <div className="-mx-2 max-h-[60vh] overflow-y-auto px-2 text-[15px]">{children}</div>
      </Dialog>
    </>
  );
}
