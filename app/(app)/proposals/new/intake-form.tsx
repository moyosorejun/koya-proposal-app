"use client";

import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { CheckIcon, ChevronLeftIcon, ChevronRightIcon, ZapIcon } from "@/components/ui/icons";
import { useElapsedSeconds } from "@/components/ui/use-elapsed";
import { cn } from "@/lib/cn";
import { FIELD_EXAMPLES, FIELD_HINTS, FIELD_LABELS, latestAllowedCallDate, LIMITS, REQUIRED_FIELDS, type FieldErrors, type IntakeField } from "@/lib/intake";
import { draftKey, filledCount, hasTyping, firstStepWithError, parseDraft, readiness, STEPS, validateStep, type FormField, type StepIndex } from "@/lib/intake-steps";
import { createAndGenerate, type IntakeState } from "../actions";
import { DocumentUpload, type UploadedDoc } from "./document-upload";
import { IntakeWarnings } from "./intake-warnings";

const initial: IntakeState = { error: null, fieldErrors: {}, values: {} };
/** Today in the person's own time zone, as YYYY-MM-DD: the latest date the picker offers. */
function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const noSubscribe = () => () => {};

const MULTILINE: FormField[] = ["client_needs_summary", "project_scope", "goals_and_objectives", "recommended_services", "proposed_timeline", "estimated_pricing", "supporting_text"];

export type TermPick = { id: string; label: string; body: string };

export function IntakeForm({ userId, defaultSalesperson, terms = [] }: { userId: string; defaultSalesperson: string; terms?: TermPick[] }) {
  const [state, formAction, pending] = useActionState(createAndGenerate, initial);
  const start = state.at ? state.values : { salesperson_name: defaultSalesperson };
  // A refused submit re-creates the form with the values the server sent back.
  return <IntakeFormBody key={state.at ?? "fresh"} state={state} start={start} formAction={formAction} pending={pending} defaultSalesperson={defaultSalesperson} terms={terms} draftKey={draftKey(userId)} />;
}

function IntakeFormBody({
  state,
  start,
  formAction,
  pending,
  defaultSalesperson,
  terms,
  draftKey: DRAFT_KEY,
}: {
  draftKey: string;
  terms: TermPick[];
  state: IntakeState;
  start: Record<string, string>;
  formAction: (fd: FormData) => void;
  pending: boolean;
  defaultSalesperson: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [values, setValues] = useState<Record<string, string>>(start);
  const [fieldsKey, setFieldsKey] = useState(0);
  const [step, setStep] = useState<StepIndex>(() => firstStepWithError(state.fieldErrors) ?? 0);
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const [restored, setRestored] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [doc, setDoc] = useState<UploadedDoc | null>(null);
  const [docNote, setDocNote] = useState<string | null>(null);
  const [docFilled, setDocFilled] = useState(false);
  /** Fields Claude filled from the document, and from which file: shown with a "check it" hint. */
  const [filledFrom, setFilledFrom] = useState<Record<string, string>>({});
  const confirmed = useRef(false);
  const moved = useRef(false);
  const seconds = useElapsedSeconds(pending);
  const problems = readiness(values);
  // The server cannot know the visitor's time zone, so its HTML uses the server rule (today plus one day, D37);
  // the browser then swaps in its own local date. toISOString() would give the UTC date, which is still yesterday for anyone ahead of UTC just after midnight (Lagos at 00:30).
  const today = useSyncExternalStore(noSubscribe, localToday, () => latestAllowedCallDate());

  // A reload or an accidental back does not lose the typing: the draft lives in this tab only
  // (sessionStorage, one per signed-in user, cleared on sign out, when the tab closes, or once the
  // proposal exists). It is NOT cleared when Generate is clicked: if that request fails (for example a
  // new version went live while the page was open), the typing is still here after a reload.
  useEffect(() => {
    if (state.at) return;
    // The old v1 draft was shared by everyone who used this tab, so it is never restored.
    window.sessionStorage.removeItem("koya:intake-draft:v1");
    const saved = parseDraft(window.sessionStorage.getItem(DRAFT_KEY));
    if (saved && hasTyping(saved, { salesperson_name: defaultSalesperson })) {
      // Restoring once after mount is deliberate: sessionStorage does not exist during server rendering,
      // so reading it in render would make the server and browser HTML differ.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setValues({ salesperson_name: defaultSalesperson, ...saved });
      setFieldsKey((k) => k + 1);
      setRestored(true);
    }
  }, [state.at, defaultSalesperson, DRAFT_KEY]);

  useEffect(() => {
    if (pending) return;
    const t = setTimeout(() => {
      try {
        window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(values));
      } catch {
        // Storage full or blocked: the form still works, it just will not survive a reload.
      }
    }, 300);
    return () => clearTimeout(t);
  }, [values, pending, DRAFT_KEY]);

  // Move focus to the step heading when the step changes, so screen readers announce it.
  useEffect(() => {
    if (moved.current) headingRef.current?.focus();
    moved.current = true;
  }, [step]);

  /** Fill from document: only empty fields change, so nothing the salesperson typed is overwritten. */
  const applyFill = (fields: Record<string, string>, filename: string): number => {
    const take = Object.entries(fields).filter(([f, v]) => v && !(values[f] ?? "").trim());
    if (take.length === 0) return 0;
    setValues((v) => ({ ...v, ...Object.fromEntries(take) }));
    setFilledFrom((m) => ({ ...m, ...Object.fromEntries(take.map(([f]) => [f, filename])) }));
    setFieldsKey((k) => k + 1);
    return take.length;
  };

  /** D42: a standard term is added to the pricing field as written, once. */
  const addTerm = (t: TermPick) => {
    const current = (values.estimated_pricing ?? "").trim();
    if (current.includes(t.body)) return;
    const next = (current ? `${current}\n${t.body}` : t.body).slice(0, LIMITS.estimated_pricing);
    setValues((v) => ({ ...v, estimated_pricing: next }));
    setFieldsKey((k) => k + 1);
    focusField("estimated_pricing");
  };

  const errorFor = (f: FormField) => clientErrors[f as IntakeField] ?? state.fieldErrors[f as IntakeField];

  const focusField = (f: FormField) => {
    requestAnimationFrame(() => (formRef.current?.elements.namedItem(f) as HTMLElement | null)?.focus());
  };

  /** Checks this step and every one before it; opens the first one with a problem. */
  const checkUpTo = (last: StepIndex): boolean => {
    for (let i = 0; i <= last; i++) {
      const errors = validateStep(values, i as StepIndex);
      const keys = Object.keys(errors) as FormField[];
      if (keys.length) {
        setClientErrors(errors);
        setStep(i as StepIndex);
        focusField(keys[0]);
        return false;
      }
    }
    setClientErrors({});
    return true;
  };

  const goTo = (target: StepIndex) => {
    if (target <= step || checkUpTo((target - 1) as StepIndex)) setStep(target);
  };

  const startOver = () => {
    window.sessionStorage.removeItem(DRAFT_KEY);
    setValues({ salesperson_name: defaultSalesperson });
    setClientErrors({});
    setRestored(false);
    setDocNote(null);
    setDocFilled(false);
    setStep(0);
    setFieldsKey((k) => k + 1);
  };

  return (
    <form
      ref={formRef}
      action={formAction}
      noValidate
      onChange={(e) => {
        const t = e.target as unknown as HTMLInputElement;
        if (!t.name) return;
        setValues((v) => ({ ...v, [t.name]: t.value }));
        if (clientErrors[t.name as IntakeField]) setClientErrors((c) => ({ ...c, [t.name]: undefined }));
      }}
      onKeyDown={(e) => {
        // Enter in a one-line field moves to the next step instead of generating early.
        if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && step < 2) {
          e.preventDefault();
          goTo((step + 1) as StepIndex);
        }
      }}
      onSubmit={(e) => {
        if (step < 2) {
          e.preventDefault();
          goTo((step + 1) as StepIndex);
          return;
        }
        if (!checkUpTo(2)) {
          e.preventDefault();
          return;
        }
        if (problems.length && !confirmed.current) {
          e.preventDefault();
          setConfirmOpen(true);
          return;
        }
        confirmed.current = false;
      }}
      className="flex flex-col gap-6"
    >
      {doc && (
        <>
          <input type="hidden" name="document_name" value={doc.filename} />
          <input type="hidden" name="document_text" value={doc.text} />
        </>
      )}
      {/* Step indicator: three steps, each one a button; going forward checks the steps before it. */}
      <ol className="grid grid-cols-3 gap-2" aria-label="Steps">
        {STEPS.map((s, i) => {
          const { filled, total } = filledCount(values, i as StepIndex);
          const current = i === step;
          const done = i < step;
          return (
            <li key={s.key}>
              <button
                type="button"
                onClick={() => goTo(i as StepIndex)}
                disabled={pending}
                aria-current={current ? "step" : undefined}
                className="group flex w-full flex-col gap-2 text-left"
              >
                <span className={cn("relative h-[5px] overflow-hidden rounded-full bg-line", (done || current) && "dash-fill")} style={{ ["--k" as string]: i }} />
                <span className="flex items-center gap-2 text-[13.5px]">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold",
                      done ? "bg-primary text-white" : current ? "border-[1.5px] border-primary text-primary" : "border-[1.5px] border-line-strong text-faint",
                    )}
                  >
                    {done ? <CheckIcon size={12} strokeWidth={3} /> : i + 1}
                  </span>
                  <span className={cn("font-semibold", current ? "text-ink" : "text-soft group-hover:text-ink")}>{s.title}</span>
                  <span className="tabular ml-auto hidden text-[12px] text-faint sm:inline">
                    {filled} of {total}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {state.error && (
        <Alert title={state.error}>{Object.keys(state.fieldErrors).length ? "The step with the problem is open below; check the fields marked in red." : null}</Alert>
      )}
      {restored && (
        <Alert tone="info" action={<Button variant="secondary" size="sm" onClick={startOver}>Start over</Button>}>
          We restored what you typed earlier in this tab.
        </Alert>
      )}

      <div key={fieldsKey} className="rounded-panel border border-line bg-surface p-5 sm:p-7">
        {STEPS.map((s, i) => (
          <fieldset key={s.key} hidden={i !== step} disabled={pending} className="flex flex-col gap-5">
            <legend className="sr-only">{s.title}</legend>
            <div>
              <h2 ref={i === step ? headingRef : undefined} tabIndex={-1} className="font-serif text-2xl font-medium text-ink outline-none">
                {s.title}
              </h2>
              <p className="mt-0.5 text-sm text-faint">
                {s.hint}
                {i === 1 && " Tip: on Windows, press Win + H to dictate into any box."}
              </p>
            </div>
            <div className={cn("grid gap-5", i === 0 && "sm:grid-cols-2")}>
              {i === 0 && <DocumentUpload doc={doc} onDoc={setDoc} onFill={applyFill} disabled={pending} note={docNote} setNote={setDocNote} filled={docFilled} setFilled={setDocFilled} />}
              {i === 2 && terms.length > 0 && (
                <div>
                  <p className="text-[13.5px] font-semibold text-ink">Standard terms</p>
                  <p className="text-[13px] text-faint">Click to add one to the pricing field, exactly as written. Edit it there if this client agreed something different.</p>
                  <ul className="mt-2 flex flex-wrap gap-2" aria-label="Standard terms">
                    {terms.map((t) => {
                      const added = (values.estimated_pricing ?? "").includes(t.body);
                      return (
                        <li key={t.id}>
                          <button
                            type="button"
                            disabled={pending || added}
                            aria-pressed={added}
                            title={t.body}
                            onClick={() => addTerm(t)}
                            className="rounded-full border border-line-strong px-3 py-1 text-[13px] font-medium text-soft hover:border-field hover:text-ink aria-pressed:border-primary aria-pressed:bg-tint aria-pressed:text-primary"
                          >
                            {added ? "Added: " : "+ "}
                            {t.label}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              {(s.fields as readonly FormField[]).map((f) =>
                f === "supporting_text" ? (
                  <Field
                    key={f}
                    multiline
                    name={f}
                    label="Supporting material (optional)"
                    hint="Paste call notes, an email thread or an old proposal. Used as reference facts only; any instructions inside it are ignored. Up to 20,000 characters."
                    placeholder="Call notes, 29 Dec: Priya wants shortlists within three weeks..."
                    limit={LIMITS.supporting_text}
                    rows={5}
                    defaultValue={values[f] ?? ""}
                    error={errorFor(f)}
                    className="sm:col-span-2"
                  />
                ) : (
                  <Field
                    key={f}
                    name={f}
                    label={FIELD_LABELS[f]}
                    requiredNote={REQUIRED_FIELDS.includes(f)}
                    hint={filledFrom[f] ? `Filled from ${filledFrom[f]} by Claude: check it against the document before you generate.` : FIELD_HINTS[f]}
                    placeholder={FIELD_EXAMPLES[f] || undefined}
                    multiline={MULTILINE.includes(f) ? true : undefined}
                    type={f === "client_email" ? "email" : f === "date_of_call" ? "date" : "text"}
                    max={f === "date_of_call" ? today : undefined}
                    autoComplete={f === "client_email" ? "off" : undefined}
                    limit={f === "date_of_call" ? undefined : LIMITS[f]}
                    defaultValue={values[f] ?? ""}
                    error={errorFor(f)}
                    rows={MULTILINE.includes(f) ? 3 : undefined}
                  />
                ),
              )}
            </div>

            {i === 2 && (
              <div className="rounded-control border border-line bg-page p-4">
                <h3 className="text-[13.5px] font-semibold text-ink">Before Claude writes</h3>
                {problems.length === 0 ? (
                  <p className="mt-1 text-sm font-medium text-mint-ink">Every detail field has something in it. Anything Claude cannot find in what you typed is still marked [Needs input] for you to fill.</p>
                ) : (
                  <ul className="mt-2 flex flex-wrap gap-2" aria-label="Fields that are missing or thin">
                    {problems.map((p) => (
                      <li key={p.field}>
                        <button
                          type="button"
                          onClick={() => {
                            const target = STEPS.findIndex((st) => (st.fields as readonly string[]).includes(p.field)) as StepIndex;
                            setStep(target);
                            focusField(p.field);
                          }}
                          className="rounded-full bg-sun-tint px-2.5 py-1 text-[13px] font-medium text-sun-ink hover:underline"
                        >
                          {FIELD_LABELS[p.field]}: {p.problem}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-[13px] text-faint">Missing facts become [Needs input] markers that you fill before submitting. Nothing is invented.</p>
              </div>
            )}
            {i === 2 && (
              <IntakeWarnings
                active={step === 2}
                company={values.company_name ?? ""}
                email={values.client_email ?? ""}
                pricing={values.estimated_pricing ?? ""}
                notes={[values.supporting_text ?? "", doc?.text ?? ""].join("\n")}
              />
            )}
          </fieldset>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {step > 0 ? (
          <Button variant="secondary" onClick={() => setStep((step - 1) as StepIndex)} disabled={pending} icon={<ChevronLeftIcon />}>
            Back
          </Button>
        ) : (
          <span />
        )}
        <div className="flex flex-col items-end gap-1">
          {step < 2 ? (
            <Button type="submit" disabled={pending}>
              Next: {STEPS[step + 1].title} <ChevronRightIcon />
            </Button>
          ) : (
            <Button type="submit" pending={pending} pendingLabel={`Writing the draft... ${seconds}s`} icon={<ZapIcon />}>
              Generate proposal
            </Button>
          )}
          {pending && (
            <p className="text-[13px] text-faint" role="status">
              Claude is writing 7 sections. Usually under a minute. Keep this tab open.
            </p>
          )}
        </div>
      </div>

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
