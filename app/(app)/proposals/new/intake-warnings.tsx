"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { priceMismatch } from "@/lib/proposal/intake-checks";
import { checkDuplicateAction } from "../actions";

type Match = { id: string; company: string; owner: string; createdAt: string; status: string };

const ago = (iso: string) => {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
};

/**
 * Two warnings on the last step, before Generate. Neither blocks: they ask the salesperson to look.
 * - A18 / E38: an open proposal for the same client email or company in the last 14 days (going ahead is logged).
 * - Price consistency: the notes name a price the pricing field does not (the proposal uses the pricing field).
 */
export function IntakeWarnings({ active, company, email, pricing, notes }: { active: boolean; company: string; email: string; pricing: string; notes: string }) {
  const [matches, setMatches] = useState<{ key: string; list: Match[]; total: number } | null>(null);
  const key = `${company.trim().toLowerCase()}|${email.trim().toLowerCase()}`;

  useEffect(() => {
    if (!active || key === "|") return;
    let live = true;
    const timer = setTimeout(() => {
      checkDuplicateAction({ company, email })
        .then((r) => {
          if (live && r.ok) setMatches({ key, list: r.matches, total: r.total });
        })
        .catch(() => undefined); // A help, not a gate: if the check fails, nothing is shown.
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [active, key, company, email]);

  const dupes = matches && matches.key === key ? matches.list : [];
  const total = matches && matches.key === key ? matches.total : 0;
  const price = active ? priceMismatch(pricing, notes) : null;
  if (!active || (dupes.length === 0 && !price)) return null;

  return (
    <div className="flex flex-col gap-3">
      {dupes.length > 0 && (
        <Alert
          tone="attention"
          title={total === 1 ? "There is already an open proposal for this company or client email" : `There are ${total} open proposals for this company or client email`}
        >
          <ul className="mt-1 flex flex-col gap-1">
            {dupes.map((d) => (
              <li key={d.id}>
                <Link href={`/proposals/${d.id}`} target="_blank" className="font-semibold underline underline-offset-2">
                  {d.company}
                </Link>{" "}
                by {d.owner || "a colleague"}, started {ago(d.createdAt)}.
              </li>
            ))}
          </ul>
          {total > dupes.length && <p className="mt-1">Showing the newest {dupes.length} of {total}.</p>}
          <p className="mt-1">You can still generate a new one; that choice is noted in its Activity.</p>
        </Alert>
      )}
      {price && (
        <Alert tone="attention" title="The prices do not match">
          Your notes mention <b>{price.notes.join(", ")}</b>, but the pricing field says <b>{price.field.join(", ") || "no price"}</b>. The proposal uses the pricing field only. Which is right? Correct the pricing field if the notes are.
        </Alert>
      )}
    </div>
  );
}
