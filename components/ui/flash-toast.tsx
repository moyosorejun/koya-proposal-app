"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { useToast, type ToastTone } from "./toast";

/** Shows one toast for a ?notice=... left by a redirect, then removes it from the address bar. */
export function FlashToast({ messages }: { messages: Record<string, { text: string; tone: ToastTone }> }) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const shown = useRef<string | null>(null);
  const notice = params.get("notice");

  useEffect(() => {
    if (!notice || shown.current === notice) return;
    shown.current = notice;
    const m = messages[notice];
    if (m) toast.show(m.text, m.tone);
    router.replace(pathname, { scroll: false });
  }, [notice, messages, toast, router, pathname]);

  return null;
}
