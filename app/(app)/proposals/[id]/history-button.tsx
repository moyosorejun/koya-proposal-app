"use client";

import { useCallback, useState } from "react";
import { MarkdownView } from "@/components/proposal/markdown-view";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { RotateIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { restoreVersionAction } from "../actions";
import { useToastAction } from "./use-action-toast";

export type VersionView = {
  version: number;
  source: string;
  /** The instruction given to Claude, or "Restored from version N". */
  note: string | null;
  by: string;
  when: string;
  content: string;
};

const SOURCE: Record<string, string> = {
  ai_generate: "Claude draft",
  ai_regenerate: "Revised with Claude",
  human_edit: "Edited by hand",
  restore: "Restored",
};

/** Every saved version of one section (A7), newest first. Restore saves the old text as a new version (E19). */
export function HistoryButton({
  proposalId,
  sectionId,
  label,
  currentVersion,
  versions,
  canRestore,
}: {
  proposalId: string;
  sectionId: string;
  label: string;
  currentVersion: number;
  versions: VersionView[];
  canRestore: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<number | null>(null);
  // The version that was current when the person looked. Restore is checked against it, so a newer
  // version saved while this window is open is never replaced unseen (same rule as Edit, side-panel 12.1).
  const [seen, setSeen] = useState(currentVersion);
  const newer = open && currentVersion !== seen;
  const close = useCallback(() => {
    setOpen(false);
    setShown(null);
  }, []);
  const [, action, pending] = useToastAction(restoreVersionAction, close);

  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => {
          setSeen(currentVersion);
          setOpen(true);
        }} aria-label={`History of ${label}`} icon={<RotateIcon />}>
        History
      </Button>
      <Dialog
        open={open}
        onClose={() => !pending && close()}
        title={`History of ${label}`}
        description={`${versions.length} saved ${versions.length === 1 ? "version" : "versions"}, newest first. Nothing is ever deleted: restoring saves the old text as a new version.`}
        className="max-w-2xl"
      >
        {newer && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-control border border-sun/40 bg-sun-tint px-3 py-2.5 text-[14px] text-ink">
            <p className="flex-1">
              <b className="font-semibold">A newer version (v{currentVersion}) was saved while this was open.</b> It is now marked Current. Look at it before restoring.
            </p>
            <Button variant="secondary" size="sm" onClick={() => setSeen(currentVersion)}>
              I have checked it
            </Button>
          </div>
        )}
        {versions.length === 0 ? (
          <p className="text-soft">No versions saved yet.</p>
        ) : (
          <ol className="flex max-h-[60vh] flex-col gap-2 overflow-y-auto pr-1">
            {versions.map((v) => {
              const current = v.version === currentVersion;
              const isOpen = shown === v.version;
              return (
                <li key={v.version} className={cn("rounded-control border px-3 py-2.5", current ? "border-primary/40 bg-tint" : "border-line")}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <b className="tabular font-semibold text-ink">v{v.version}</b>
                    <span className="text-ink">{SOURCE[v.source] ?? v.source}</span>
                    {current && <span className="text-[12px] font-semibold text-primary">Current</span>}
                    <span className="text-[12px] text-faint">
                      {v.by} · {v.when}
                    </span>
                  </div>
                  {v.note && <p className="mt-0.5 text-[13px] text-soft">“{v.note}”</p>}
                  <div className="mt-1.5 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setShown(isOpen ? null : v.version)}
                      className="text-[13px] font-semibold text-primary hover:underline"
                    >
                      {isOpen ? "Hide text" : "Show text"}
                    </button>
                    {canRestore && !current && (
                      <form action={action}>
                        <input type="hidden" name="proposalId" value={proposalId} />
                        <input type="hidden" name="sectionId" value={sectionId} />
                        <input type="hidden" name="restore" value={v.version} />
                        <input type="hidden" name="version" value={seen} />
                        <Button type="submit" variant="secondary" size="sm" pending={pending} pendingLabel="Restoring..." disabledReason={newer ? "A newer version was saved. Check it first." : null}>
                          Restore v{v.version}
                        </Button>
                      </form>
                    )}
                  </div>
                  {isOpen && (
                    <div className="mt-2 rounded-control border border-line bg-paper px-4 py-3 text-[14px]">
                      <MarkdownView source={v.content} />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {!canRestore && versions.length > 1 && <p className="text-[12.5px] text-faint">Restoring is not available in this status.</p>}
        <div className="flex justify-end">
          <Button variant="secondary" onClick={close} disabled={pending}>
            Close
          </Button>
        </div>
      </Dialog>
    </>
  );
}
