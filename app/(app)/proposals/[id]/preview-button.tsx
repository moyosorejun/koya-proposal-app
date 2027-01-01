"use client";

import { useState } from "react";
import { MarkdownView } from "@/components/proposal/markdown-view";
import { Button } from "@/components/ui/button";
import { EyeIcon, XIcon } from "@/components/ui/icons";

export type PreviewSection = { number: number; title: string; parts: { key: string; subheading: string | null; text: string }[] };

/**
 * "Preview" (Mo, 1 Jan): the proposal laid out as the client page shows it, in a full-screen window,
 * with no edit buttons or side panel, so the salesperson can read it through before submitting.
 * It shows the current saved text every time it opens. Optional: Submit works without it.
 */
export function PreviewButton({ clientName, companyName, salespersonName, dateLabel, sections, gaps }: { clientName: string; companyName: string; salespersonName: string; dateLabel: string; sections: PreviewSection[]; gaps: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" icon={<EyeIcon />} onClick={() => setOpen(true)} title="See the proposal as the client will">
        Preview
      </Button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={`Preview of the proposal for ${companyName}`} className="fixed inset-0 z-50 flex flex-col bg-[rgb(22_34_43/0.55)]" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
          <div className="flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3 sm:px-8">
            <div className="min-w-0">
              <p className="truncate text-[15px] font-semibold text-ink">Preview: what the client will see</p>
              <p className="text-[13px] text-soft">
                {gaps > 0 ? `${gaps} ${gaps === 1 ? "gap is" : "gaps are"} still marked "Needs input": fill ${gaps === 1 ? "it" : "them"} before you submit.` : "Saved text only. The approval stamp and link date are added when it is approved and sent."}
              </p>
            </div>
            <Button variant="secondary" icon={<XIcon />} onClick={() => setOpen(false)} autoFocus>
              Close preview
            </Button>
          </div>
          <div className="flex-1 overflow-y-auto bg-page px-3 py-8 sm:px-8" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
            <article className="mx-auto max-w-[860px] overflow-hidden rounded-doc border border-line bg-paper shadow-doc">
              <header className="border-b border-line px-6 pt-12 pb-10 sm:px-16 sm:pt-16">
                <p className="text-[11px] font-bold tracking-[0.16em] text-primary">KOYA TALENT</p>
                <p className="mt-10 text-[13px] text-faint">Proposal for</p>
                <h1 className="mt-1 font-serif text-[38px] leading-[1.05] font-medium tracking-[-0.015em] text-ink sm:text-[48px]">{clientName}</h1>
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
                <section key={section.number} className="border-t border-line px-6 py-9 first-of-type:border-t-0 sm:px-16">
                  <p className="text-[12px] font-semibold text-faint">{section.number}</p>
                  <h2 className="mt-1 mb-4 font-serif text-[27px] leading-tight font-medium tracking-[-0.01em] text-ink">{section.title}</h2>
                  <div className="flex flex-col gap-6">
                    {section.parts.map((part) => (
                      <div key={part.key} className="flex flex-col gap-3">
                        {part.subheading && <h3 className="font-serif text-[21px] font-medium text-ink">{part.subheading}</h3>}
                        <MarkdownView source={part.text} document />
                      </div>
                    ))}
                  </div>
                </section>
              ))}
              <footer className="border-t border-line px-6 py-9 font-serif text-[17.5px] text-soft sm:px-16">
                <p>Warm regards,</p>
                <p className="mt-3 font-semibold text-ink">{salespersonName}</p>
                <p>Koya Talent</p>
              </footer>
            </article>
          </div>
        </div>
      )}
    </>
  );
}
