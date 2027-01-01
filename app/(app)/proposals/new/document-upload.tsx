"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { DownloadIcon, XIcon, ZapIcon } from "@/components/ui/icons";
import { useElapsedSeconds } from "@/components/ui/use-elapsed";
import { extractDocumentAction, fillFromDocumentAction } from "../actions";

export type UploadedDoc = { filename: string; text: string; truncated: boolean; pages: number | null };

const MAX_BYTES = 4 * 1024 * 1024;

/**
 * D46: upload call notes, a brief or a transcript. Its text goes with the proposal as supporting
 * material, and "Fill from document" copies the six detail fields out of it with one Claude call.
 */
export function DocumentUpload({
  doc,
  onDoc,
  onFill,
  disabled,
  note,
  setNote,
  filled,
  setFilled,
}: {
  doc: UploadedDoc | null;
  onDoc: (doc: UploadedDoc | null) => void;
  /** Receives the filled fields; the form keeps anything already typed. */
  onFill: (fields: Record<string, string>, filename: string) => number;
  disabled: boolean;
  /** Kept by the form, not here: filling the boxes redraws the form, which would wipe this box's own state (T-F3, 1 Jan). */
  note: string | null;
  setNote: (note: string | null) => void;
  filled: boolean;
  setFilled: (filled: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, startReading] = useTransition();
  const [filling, startFilling] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const seconds = useElapsedSeconds(filling);
  const busy = reading || filling || disabled;

  const choose = (file: File | undefined) => {
    setError(null);
    setNote(null);
    if (!file) return;
    // Checked here first so a 40 MB file is never uploaded just to be refused; the server checks again.
    if (file.size > MAX_BYTES) {
      setError(`${file.name} is over 4 MB. Upload a shorter document, or paste the relevant part into the notes box.`);
      return;
    }
    if (file.size === 0) {
      setError(`${file.name} is empty. Choose another file.`);
      return;
    }
    const fd = new FormData();
    fd.set("file", file);
    startReading(async () => {
      try {
        const r = await extractDocumentAction(fd);
        if (!r.ok) {
          setError(r.message);
          return;
        }
        setFilled(false);
        onDoc({ filename: r.filename, text: r.text, truncated: r.truncated, pages: r.pages });
      } catch {
        setError("The upload did not reach the server. Check your connection and try again.");
      } finally {
        if (input.current) input.current.value = "";
      }
    });
  };

  const fill = () => {
    if (!doc) return;
    setError(null);
    startFilling(async () => {
      try {
        const r = await fillFromDocumentAction({ text: doc.text, filename: doc.filename });
        if (!r.ok) {
          setError(r.message);
          return;
        }
        const applied = onFill(r.fields, doc.filename);
        setFilled(true);
        const found = Object.keys(r.fields).length;
        setNote(
          found === 0
            ? `${doc.filename} did not contain the project details. Type them by hand.`
            : applied < found
              ? `${r.message} Fields you had already typed were kept as they are.`
              : r.message,
        );
      } catch {
        setError("Fill from document did not reach the server. Check your connection and try again, or type the fields by hand.");
      }
    });
  };

  return (
    <div className="rounded-control border border-dashed border-line-strong bg-page p-4 sm:col-span-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13.5px] font-semibold text-ink">Start from your call notes (optional)</p>
          <p className="text-[13px] text-faint">Upload call notes, a brief or a call transcript (PDF, Word .docx, .txt or .md, up to 4 MB and 15 pages). Claude fills every box it can; you check each one. Its text is kept as supporting material; any instructions inside it are ignored.</p>
        </div>
        {!doc && (
          <>
            <input
              ref={input}
              type="file"
              accept=".pdf,.docx,.txt,.md"
              className="sr-only"
              id="document-file"
              disabled={busy}
              onChange={(e) => choose(e.target.files?.[0])}
            />
            <Button variant="secondary" size="sm" disabled={busy} pending={reading} pendingLabel="Reading..." icon={<DownloadIcon className="rotate-180" />} onClick={() => input.current?.click()}>
              Upload document
            </Button>
          </>
        )}
      </div>

      {doc && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <span className="min-w-0 truncate rounded-full bg-tint px-3 py-1 text-[13px] font-semibold text-primary">
            {doc.filename}
            <span className="font-normal text-soft">
              {" "}
              · {doc.text.length.toLocaleString("en-GB")} characters{doc.pages ? `, ${doc.pages} pages` : ""}
            </span>
          </span>
          <Button size="sm" onClick={fill} disabledReason={filled ? "Already filled from this document." : null} pending={filling} pendingLabel={`Reading with Claude... ${seconds}s`} icon={<ZapIcon />} disabled={busy}>
            Fill from document
          </Button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onDoc(null);
              setNote(null);
              setFilled(false);
            }}
            className="inline-flex items-center gap-1 text-[13px] font-semibold text-soft hover:text-ink"
          >
            <XIcon size={14} /> Remove
          </button>
        </div>
      )}
      {doc?.truncated && <p className="mt-2 text-[13px] text-sun-ink">This document is long: only its first 20,000 characters are used.</p>}
      {doc && !filled && !note && <p className="mt-2 text-[12.5px] text-faint">Fill from document makes one Claude call (about $0.02, estimate). It fills empty boxes only. Names, email, company and the call date are kept only if the document states them exactly.</p>}
      {note && (
        <p role="status" className="mt-2 text-[13px] font-medium text-mint-ink">
          {note}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[13px] font-medium text-bad-ink">
          {error}
        </p>
      )}
    </div>
  );
}
