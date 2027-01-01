"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MarkdownView } from "@/components/proposal/markdown-view";
import { Button } from "@/components/ui/button";
import { EyeIcon, XIcon } from "@/components/ui/icons";

export type PreviewSection = { number: number; title: string; parts: { key: string; subheading: string | null; text: string }[] };

/**
 * "Preview" (Mo, 1 Jan): the proposal as the client will read it, as a paper page in the centre of the
 * screen over a faded background, scrolling like a PDF. No edit buttons or side panels. It shows the
 * current saved text every time it opens. Optional: Submit works without it.
 * Drawn straight into <body> (a portal), so no page layout around it can clip it or show through.
 */
export function PreviewButton({ clientName, companyName, salespersonName, dateLabel, sections, gaps }: { clientName: string; companyName: string; salespersonName: string; dateLabel: string; sections: PreviewSection[]; gaps: number }) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // the page behind stays still while the preview scrolls
    const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", onKey);
      back?.focus();
    };
  }, [open]);

  const overlay = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview of the proposal for ${companyName}`}
      className="fixed inset-0 z-[100] flex animate-fade-in justify-center bg-[rgb(12_20_26/0.72)] backdrop-blur-[3px]"
      onClick={(e) => e.target === e.currentTarget && setOpen(false)}
    >
      <div className="relative flex h-full w-full max-w-[880px] flex-col px-3 py-4 sm:px-6 sm:py-8" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
        <div className="mb-3 flex items-center justify-between gap-3 text-white">
          <p className="min-w-0 text-[14px]">
            <span className="font-semibold">Preview</span>
            <span className="text-white/80">
              {" "}
              · {gaps > 0 ? `${gaps} ${gaps === 1 ? "gap is" : "gaps are"} still marked "Needs input"` : "what the client will see"}
            </span>
          </p>
          <button
            ref={closeRef}
            type="button"
            onClick={() => setOpen(false)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-[13.5px] font-semibold text-white hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white"
          >
            <XIcon size={15} /> Close
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto rounded-[6px] shadow-[0_30px_80px_-20px_rgb(0_0_0/0.6)]">
          <article className="bg-paper">
            <header className="border-b border-line px-7 pt-14 pb-10 sm:px-16 sm:pt-16">
              <p className="text-[11px] font-bold tracking-[0.16em] text-primary">KOYA TALENT</p>
              <p className="mt-10 text-[13px] text-faint">Proposal for</p>
              <h1 className="mt-1 font-serif text-[36px] leading-[1.05] font-medium tracking-[-0.015em] text-ink sm:text-[46px]">{clientName}</h1>
              <p className="mt-1 font-serif text-xl text-soft">{companyName}</p>
              <dl className="mt-8 flex flex-wrap gap-x-8 gap-y-3 text-[13px] text-faint">
                <div>
                  <dt>Prepared by</dt>
                  <dd className="text-[14px] font-semibold text-ink">{salespersonName}, Koya Talent</dd>
                </div>
                <div>
                  <dt>Date</dt>
                  <dd className="text-[14px] font-semibold text-ink">{dateLabel}</dd>
                </div>
              </dl>
            </header>
            {sections.map((section) => (
              <section key={section.number} className="border-t border-line px-7 py-9 first-of-type:border-t-0 sm:px-16">
                <p className="text-[12px] font-semibold text-faint">{section.number}</p>
                <h2 className="mt-1 mb-4 font-serif text-[26px] leading-tight font-medium tracking-[-0.01em] text-ink">{section.title}</h2>
                <div className="flex flex-col gap-6">
                  {section.parts.map((part) => (
                    <div key={part.key} className="flex flex-col gap-3">
                      {part.subheading && <h3 className="font-serif text-[20px] font-medium text-ink">{part.subheading}</h3>}
                      <MarkdownView source={part.text} document />
                    </div>
                  ))}
                </div>
              </section>
            ))}
            <footer className="border-t border-line px-7 pt-9 pb-14 font-serif text-[17px] text-soft sm:px-16">
              <p>Warm regards,</p>
              <p className="mt-3 font-semibold text-ink">{salespersonName}</p>
              <p>Koya Talent</p>
            </footer>
          </article>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <Button variant="secondary" icon={<EyeIcon />} onClick={() => setOpen(true)} title="See the proposal as the client will">
        Preview
      </Button>
      {open && createPortal(overlay, document.body)}
    </>
  );
}
