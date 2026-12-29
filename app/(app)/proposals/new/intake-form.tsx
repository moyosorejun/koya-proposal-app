"use client";

import { useActionState, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { useElapsedSeconds } from "@/components/ui/use-elapsed";
import { cn } from "@/lib/cn";
import { FIELD_LABELS, LIMITS, REQUIRED_FIELDS, type IntakeField } from "@/lib/intake";
import { createAndGenerate, type IntakeState } from "../actions";

const initial: IntakeState = { error: null, fieldErrors: {}, values: {} };

const GROUPS: { title: string; hint: string; fields: IntakeField[] }[] = [
  { title: "Client", hint: "Who the proposal is for.", fields: ["client_name", "client_email", "company_name", "date_of_call", "salesperson_name"] },
  {
    title: "The project",
    hint: "What the client told you on the call.",
    fields: ["client_needs_summary", "project_scope", "goals_and_objectives", "recommended_services"],
  },
  { title: "Commercials", hint: "Only what was actually agreed or quoted.", fields: ["proposed_timeline", "estimated_pricing"] },
];

const MULTILINE: IntakeField[] = ["client_needs_summary", "project_scope", "goals_and_objectives", "recommended_services", "proposed_timeline", "estimated_pricing"];
const VAGUE = /^(tbd|tbc|n\/?a|none|unknown|not sure|\?+|-+)$/i;

/** Optional fields that are empty or too vague, shown before paying for a generation (A4, light version). */
export function readiness(values: Record<string, string>) {
  return MULTILINE.map((f) => {
    const v = (values[f] ?? "").trim();
    if (!v) return { field: f, problem: "missing" as const };
    if (VAGUE.test(v) || v.split(/\s+/).length < 2) return { field: f, problem: "looks thin" as const };
    return { field: f, problem: null };
  }).filter((r) => r.problem);
}

export function IntakeForm({ defaultSalesperson }: { defaultSalesperson: string }) {
  const [state, formAction, pending] = useActionState(createAndGenerate, initial);
  const start = state.at ? state.values : { salesperson_name: defaultSalesperson };
  // A refused submit re-creates the form with the values the server sent back.
  return <IntakeFormBody key={state.at ?? "fresh"} state={state} start={start} formAction={formAction} pending={pending} />;
}

function IntakeFormBody({
  state,
  start,
  formAction,
  pending,
}: {
  state: IntakeState;
  start: Record<string, string>;
  formAction: (fd: FormData) => void;
  pending: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<Record<string, string>>(start);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const confirmed = useRef(false);
  const seconds = useElapsedSeconds(pending);
  const problems = readiness(values);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      onChange={(e) => {
        const t = e.target as unknown as HTMLInputElement;
        if (t.name) setValues((v) => ({ ...v, [t.name]: t.value }));
      }}
      onSubmit={(e) => {
        if (problems.length && !confirmed.current) {
          e.preventDefault();
          setConfirmOpen(true);
        }
        confirmed.current = false;
      }}
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]"
    >
      <div className="flex min-w-0 flex-col gap-6">
        {state.error && <Alert title={state.error}>{Object.keys(state.fieldErrors).length ? "Check the fields marked in red below." : null}</Alert>}
        {GROUPS.map((group) => (
          <Card key={group.title} title={group.title}>
            <p className="-mt-2 mb-4 text-sm text-faint">{group.hint}</p>
            <div className={cn("grid gap-5", group.title === "Client" && "sm:grid-cols-2")}>
              {group.fields.map((f) => (
                <Field
                  key={f}
                  name={f}
                  label={FIELD_LABELS[f]}
                  requiredNote={REQUIRED_FIELDS.includes(f)}
                  multiline={MULTILINE.includes(f) ? true : undefined}
                  type={f === "client_email" ? "email" : f === "date_of_call" ? "date" : "text"}
                  max={f === "date_of_call" ? today : undefined}
                  autoComplete={f === "client_email" ? "off" : undefined}
                  limit={f === "date_of_call" ? undefined : LIMITS[f]}
                  defaultValue={start[f] ?? ""}
                  error={state.fieldErrors[f]}
                  rows={MULTILINE.includes(f) ? 3 : undefined}
                  readOnly={pending}
                />
              ))}
            </div>
          </Card>
        ))}
      </div>

      <aside className="flex flex-col gap-6 lg:sticky lg:top-6 lg:self-start">
        <Card title="Supporting material">
          <Field
            multiline
            name="supporting_text"
            label="Paste notes, an old proposal or call notes"
            hint="Optional. Used as reference facts only; any instructions inside it are ignored. Plain text, up to 20,000 characters. File upload comes in a later phase."
            limit={LIMITS.supporting_text}
            rows={6}
            defaultValue={start.supporting_text ?? ""}
            error={state.fieldErrors.supporting_text}
            readOnly={pending}
          />
        </Card>

        <Card title="Readiness">
          {problems.length === 0 ? (
            <p className="text-sm font-medium text-mint-ink">Everything Claude needs is here.</p>
          ) : (
            <ul className="flex flex-col gap-2" aria-label="Fields that are missing or thin">
              {problems.map((p) => (
                <li key={p.field} className="rounded-control bg-sun-tint px-3 py-2 text-sm font-medium text-sun-ink">
                  {FIELD_LABELS[p.field]}: {p.problem}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[13px] text-faint">Missing facts become [Needs input] markers that you fill before submitting.</p>
          <Button type="submit" fullWidth className="mt-5" pending={pending} pendingLabel={`Generating... ${seconds}s`}>
            Generate proposal
          </Button>
          {pending && (
            <p className="mt-2 text-center text-[13px] text-faint" role="status">
              Claude is writing 7 sections. This usually takes under a minute. Keep this tab open.
            </p>
          )}
        </Card>
      </aside>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Generate with gaps marked?"
        description={`${problems.map((p) => FIELD_LABELS[p.field]).join(", ")} ${problems.length === 1 ? "is" : "are"} missing or thin. Fill them in, or generate now and fill the [Needs input] markers afterwards.`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              Fill them in
            </Button>
            <Button
              onClick={() => {
                setConfirmOpen(false);
                confirmed.current = true;
                formRef.current?.requestSubmit();
              }}
            >
              Generate with gaps
            </Button>
          </>
        }
      />
    </form>
  );
}
