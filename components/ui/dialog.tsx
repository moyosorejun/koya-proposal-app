"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Props = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Buttons for the bottom row (the primary action last). */
  actions?: ReactNode;
  className?: string;
};

/**
 * A modal dialog on the browser's own <dialog> element: showModal() traps focus,
 * Escape closes it, and focus returns to the button that opened it.
 */
export function Dialog({ open, onClose, title, description, children, actions, className }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // showModal() focuses the first button it finds. A field marked data-autofocus (for example a
      // comment box) takes the cursor instead, so typing straight away goes where it should.
      dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // A click on the dark backdrop (outside the panel) closes the dialog.
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      className={cn(
        "m-auto w-[calc(100%-2rem)] max-w-lg rounded-panel border border-line bg-surface p-0 text-ink shadow-dialog",
        className,
      )}
    >
      {open && (
        <div className="flex flex-col gap-4 p-6">
          <div>
            <h2 id={titleId} className="font-serif text-2xl font-medium">
              {title}
            </h2>
            {description && (
              <p id={descId} className="mt-1 text-soft">
                {description}
              </p>
            )}
          </div>
          {children}
          {actions && <div className="flex flex-wrap justify-end gap-3 pt-2">{actions}</div>}
        </div>
      )}
    </dialog>
  );
}
