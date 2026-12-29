"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/** Shared look for text inputs and text areas (10px radius, D28 outline that reaches 3:1). */
export const inputClasses = cn(
  "w-full rounded-control border border-field bg-surface px-3 py-2 text-[15px] text-ink placeholder:text-faint",
  "focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-0",
  "read-only:bg-page disabled:cursor-not-allowed disabled:bg-page disabled:text-soft",
  "aria-invalid:border-bad-ink",
);

/** The count appears from 80% of the limit, so it only shows when it matters (08). */
export const COUNT_FROM = 0.8;

type Common = {
  label: ReactNode;
  name: string;
  error?: string | null;
  hint?: ReactNode;
  /** Shown as a small "Required" note next to the label. */
  requiredNote?: boolean;
  /** Character limit for the count. Not a hard stop in the browser: going over shows the
   *  count in red and the server refuses the value (E7), so pasted text is never cut silently. */
  limit?: number;
  className?: string;
};

type InputFieldProps = Common & { multiline?: false } & Omit<InputHTMLAttributes<HTMLInputElement>, "name">;
type TextareaFieldProps = Common & { multiline: true } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "name">;
export type FieldProps = InputFieldProps | TextareaFieldProps;

function initialLength(value: unknown): number {
  return typeof value === "string" ? value.length : 0;
}

/** Label, input, hint, field-level error and character count, wired up for screen readers. */
export function Field(props: FieldProps) {
  const { label, name, error, hint, requiredNote, className } = props;
  const autoId = useId();
  const id = props.id ?? `${name}-${autoId}`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const countId = `${id}-count`;
  const limit = props.limit;
  const [length, setLength] = useState(() => initialLength(props.value ?? props.defaultValue));

  const showCount = typeof limit === "number" && limit > 0 && length >= Math.floor(limit * COUNT_FROM);
  const describedBy = [hint ? hintId : null, error ? errorId : null, showCount ? countId : null].filter(Boolean).join(" ") || undefined;

  const shared = {
    id,
    name,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    className: cn(inputClasses, props.multiline && "min-h-24 resize-y"),
  } as const;

  let control: ReactNode;
  if (props.multiline) {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { label: _l, name: _n, error: _e, hint: _h, requiredNote: _r, limit: _x, className: _c, multiline: _m, onChange, ...rest } = props;
    control = (
      <textarea
        {...rest}
        {...shared}
        onChange={(e) => {
          setLength(e.target.value.length);
          onChange?.(e);
        }}
      />
    );
  } else {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { label: _l, name: _n, error: _e, hint: _h, requiredNote: _r, limit: _x, className: _c, multiline: _m, onChange, ...rest } = props;
    control = (
      <input
        {...rest}
        {...shared}
        onChange={(e) => {
          setLength(e.target.value.length);
          onChange?.(e);
        }}
      />
    );
  }

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold text-ink">
          {label}
          {requiredNote && <span className="ml-2 text-[13px] font-medium text-faint">Required</span>}
        </label>
        {showCount && (
          <span id={countId} className={cn("tabular text-[13px]", length > limit! ? "font-semibold text-bad-ink" : "text-faint")}>
            {length} / {limit}
          </span>
        )}
      </div>
      {control}
      {hint && (
        <p id={hintId} className="text-[13px] text-faint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-[13px] font-medium text-bad-ink">
          {error}
        </p>
      )}
    </div>
  );
}
