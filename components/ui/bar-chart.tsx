// A small bar chart for the admin Overview. Plain HTML bars (no chart library), with the numbers
// also in a visually hidden table so screen readers get the same data.
import { cn } from "@/lib/cn";

export type Bar = { key: string; label: string; value: number };

export function BarChart({ title, bars, format = (v) => String(v), tone = "primary", emptyText = "Nothing yet in this period." }: { title: string; bars: Bar[]; format?: (v: number) => string; tone?: "primary" | "sun" | "bad"; emptyText?: string }) {
  const max = Math.max(0, ...bars.map((b) => b.value));
  const fill = tone === "sun" ? "bg-sun" : tone === "bad" ? "bg-bad-ink" : "bg-primary";
  return (
    <figure className="m-0">
      {max === 0 ? (
        <p className="py-8 text-center text-[13.5px] text-faint">{emptyText}</p>
      ) : (
        <div aria-hidden="true" className="flex h-36 items-end gap-[3px] border-b border-line-strong">
          {bars.map((b) => (
            <div key={b.key} className="group relative flex h-full flex-1 flex-col justify-end" title={`${b.label}: ${format(b.value)}`}>
              <div className={cn("min-h-[2px] rounded-t-[3px] transition-[height]", fill, b.value === 0 && "opacity-20")} style={{ height: `${(b.value / max) * 100}%` }} />
            </div>
          ))}
        </div>
      )}
      {max > 0 && (
        <div aria-hidden="true" className="mt-1.5 flex justify-between text-[11.5px] text-faint">
          <span>{bars[0]?.label}</span>
          <span>Peak {format(max)}</span>
          <span>{bars[bars.length - 1]?.label}</span>
        </div>
      )}
      <table className="sr-only">
        <caption>{title}</caption>
        <tbody>
          {bars.map((b) => (
            <tr key={b.key}>
              <th scope="row">{b.label}</th>
              <td>{format(b.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Horizontal bars for a few named totals (proposals per stage, people per role). */
export function SplitBars({ title, rows }: { title: string; rows: Bar[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul aria-label={title} className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="mb-1 flex justify-between text-[13.5px]">
            <span className="text-ink">{r.label}</span>
            <span className="tabular font-semibold text-ink">{r.value}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-draft" aria-hidden="true">
            <div className="h-full rounded-full bg-primary" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
