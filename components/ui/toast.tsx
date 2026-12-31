"use client";

import { usePathname } from "next/navigation";
import { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type ToastTone = "success" | "error";
/** `path`: the page it was shown on. An error is only about that page. */
type Toast = { id: number; tone: ToastTone; message: string; path: string };

/** Success toasts close themselves after this long. Error toasts stay until closed (handoff rule), until the
 *  same action is tried again, or until the person moves to another page (side-panel finding 1: an old
 *  "may have been sent" error stayed on screen after the retry worked). */
export const SUCCESS_TOAST_MS = 7000; // long enough to read twice (side-panel finding 10)

type ToastApi = {
  /** Returns the toast's id, so the caller can take it away later. */
  show: (message: string, tone?: ToastTone) => number;
  dismiss: (id: number) => void;
};
const ToastContext = createContext<ToastApi | null>(null);

/** Shows a toast. Use the button's verb: "Sent", "Approved" (08). */
export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error("useToast must be used inside <ToastProvider>.");
  return api;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);
  const show = useCallback((message: string, tone: ToastTone = "success") => {
    const id = nextId.current++;
    const path = window.location.pathname;
    // Errors left from another page go now; they were already hidden there (below).
    setToasts((all) => [...all.filter((t) => t.tone === "success" || t.path === path).slice(-3), { id, tone, message, path }]);
    return id;
  }, []);
  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  // A different page: an error about the last one no longer applies here, so it is not drawn.
  // Successes finish on their own; errors shown on the new page itself (a redirect's notice) stay.
  // The page address is read in its own Suspense boundary (Cache Components does not allow it in the shell).
  const [pathname, setPathname] = useState<string | null>(null);
  const visible = pathname === null ? toasts : toasts.filter((t) => t.tone === "success" || t.path === pathname);

  return (
    <ToastContext.Provider value={api}>
      <Suspense fallback={null}>
        <PathWatcher onChange={setPathname} />
      </Suspense>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4 sm:items-end sm:px-6">
        {/* Two live regions: errors are announced straight away, successes politely. */}
        <div role="status" aria-live="polite" className="flex flex-col items-center gap-2 sm:items-end">
          {visible.filter((t) => t.tone === "success").map((t) => (
            <ToastItem key={t.id} toast={t} onClose={() => dismiss(t.id)} />
          ))}
        </div>
        <div role="alert" aria-live="assertive" className="flex flex-col items-center gap-2 sm:items-end">
          {visible.filter((t) => t.tone === "error").map((t) => (
            <ToastItem key={t.id} toast={t} onClose={() => dismiss(t.id)} />
          ))}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

/** Tells the provider which page is showing. Renders nothing. */
function PathWatcher({ onChange }: { onChange: (path: string) => void }) {
  const path = usePathname();
  useEffect(() => onChange(path), [path, onChange]);
  return null;
}

function ToastItem({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  useEffect(() => {
    if (toast.tone !== "success") return; // error toasts stay until closed
    const timer = setTimeout(onClose, SUCCESS_TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast.tone, onClose]);

  return (
    <div
      className={cn(
        "pointer-events-auto flex max-w-sm animate-toast-in items-start gap-3 rounded-control border px-4 py-3 text-sm font-medium shadow-dialog",
        toast.tone === "success" ? "border-mint-ink/20 bg-mint text-mint-ink" : "border-bad-ink/20 bg-bad text-bad-ink",
      )}
    >
      <span className="flex-1">{toast.message}</span>
      <button type="button" onClick={onClose} aria-label="Close message" className="-mr-1 rounded px-1 leading-5 hover:bg-black/5">
        ×
      </button>
    </div>
  );
}
