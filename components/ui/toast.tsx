"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export type ToastTone = "success" | "error";
type Toast = { id: number; tone: ToastTone; message: string };

/** Success toasts close themselves after this long. Error toasts stay until closed (handoff rule). */
export const SUCCESS_TOAST_MS = 7000; // long enough to read twice (side-panel finding 10)

type ToastApi = { show: (message: string, tone?: ToastTone) => void };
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
    setToasts((all) => [...all.slice(-3), { id, tone, message }]);
  }, []);
  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4 sm:items-end sm:px-6">
        {/* Two live regions: errors are announced straight away, successes politely. */}
        <div role="status" aria-live="polite" className="flex flex-col items-center gap-2 sm:items-end">
          {toasts.filter((t) => t.tone === "success").map((t) => (
            <ToastItem key={t.id} toast={t} onClose={() => dismiss(t.id)} />
          ))}
        </div>
        <div role="alert" aria-live="assertive" className="flex flex-col items-center gap-2 sm:items-end">
          {toasts.filter((t) => t.tone === "error").map((t) => (
            <ToastItem key={t.id} toast={t} onClose={() => dismiss(t.id)} />
          ))}
        </div>
      </div>
    </ToastContext.Provider>
  );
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
