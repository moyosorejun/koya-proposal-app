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
      <div className="relative flex h-full w-full flex-col px-3 py-4 sm:px-6 sm:py-6" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
        <div className="mx-auto mb-3 flex w-full max-w-[210mm] items-center justify-between gap-3 text-white">
          <p className="min-w-0 text-[14px]">
            <span className="font-semibold">Preview</span>
            <span className="text-white/80">
              {" "}
              · {gaps > 0 ? `${gaps} ${gaps === 1 ? "gap is" : "gaps are"} still marked "Needs input"` : "A4, as the client will see it"}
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

        {/* The scroll area. The sheet is A4: 210 mm wide, at least 297 mm tall, with the PDF's own margins
            and type sizes (lib/pdf/proposal-pdf.tsx), and a faint line where each A4 page would end. */}
        <div className="min-h-0 flex-1 overflow-auto" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <article
            className="mx-auto min-h-[297mm] w-[210mm] max-w-full bg-paper pb-[56pt] shadow-[0_30px_80px_-20px_rgb(0_0_0/0.6)]"
            style={{ backgroundImage: "repeating-linear-gradient(to bottom, transparent 0, transparent calc(297mm - 1px), rgb(22 34 43 / 0.18) calc(297mm - 1px), rgb(22 34 43 / 0.18) 297mm)" }}
          >
            <header className="border-b border-line px-[56pt] pt-[52pt] pb-[34pt]">
              <p className="text-[8.5pt] font-bold tracking-[0.2em] text-primary">KOYA TALENT</p>
              <p className="mt-[30pt] text-[9.5pt] text-faint">Proposal for</p>
              <h1 className="mt-[4pt] font-serif text-[30pt] leading-[1.1] text-ink">{clientName}</h1>
              <p className="mt-[3pt] font-serif text-[15pt] text-soft">{companyName}</p>
              <p className="mt-[18pt] text-[9pt] text-faint">
                Prepared by {salespersonName}, Koya Talent · {dateLabel}
              </p>
            </header>
            <div className="px-[56pt] pt-[26pt] font-serif text-[11.5pt] text-[#25323B] [&_li]:text-[11.5pt] [&_li]:leading-[18pt] [&_p]:text-[11.5pt] [&_p]:leading-[18pt]">
              {sections.map((section) => (
                <section key={section.number} className="mb-[18pt]">
                  <p className="font-sans text-[8.5pt] font-bold text-faint">{section.number}</p>
                  <h2 className="mb-[8pt] font-serif text-[18pt] text-ink">{section.title}</h2>
                  <div className="flex flex-col gap-[6pt]">
                    {section.parts.map((part) => (
                      <div key={part.key} className="flex flex-col gap-[4pt]">
                        {part.subheading && <h3 className="mt-[6pt] font-serif text-[12.5pt] font-bold text-ink">{part.subheading}</h3>}
                        <MarkdownView source={part.text} document />
                      </div>
                    ))}
                  </div>
                </section>
              ))}
              <footer className="mt-[10pt] border-t border-line pt-[14pt]">
                <p>Warm regards,</p>
                <p className="mt-[8pt] font-bold text-ink">{salespersonName}</p>
                <p>Koya Talent</p>
              </footer>
            </div>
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
