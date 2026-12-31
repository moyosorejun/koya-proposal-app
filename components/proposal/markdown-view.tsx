import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { parseMarkdown, type Inline } from "@/lib/markdown";
import { unitText } from "@/lib/proposal/editor-view";

const MARK = "rounded-[2px] bg-mark box-decoration-clone px-0.5 text-inherit";

/**
 * Splits inline text into pieces, marking the words flagged in `words` (new since the approver's
 * comment). Words are counted across the whole paragraph, so a word split by formatting ("**15%**,")
 * still lines up with the plain-text comparison in changedUnitDetails.
 */
type Counter = { index: number; inWord: boolean };
function pieces(text: string, words: boolean[], counter: Counter): Array<{ text: string; on: boolean }> {
  const tokens = text.split(/(\s+)/).filter((t) => t !== "");
  const status: Array<boolean | null> = tokens.map((t) => {
    if (/^\s+$/.test(t)) {
      counter.inWord = false;
      return null;
    }
    const i = counter.inWord ? counter.index - 1 : counter.index++;
    counter.inWord = true;
    return Boolean(words[i]);
  });
  // A space is highlighted only between two highlighted words, so a run reads as one mark.
  const out: Array<{ text: string; on: boolean }> = [];
  tokens.forEach((t, k) => {
    let on = status[k];
    if (on === null) on = Boolean(status[k - 1]) && Boolean(status[k + 1]);
    const last = out[out.length - 1];
    if (last && last.on === on) last.text += t;
    else out.push({ text: t, on });
  });
  return out;
}

/** The pieces of one inline, computed in reading order (eagerly, so the word count never runs out of order). */
function marked(text: string, words: boolean[] | null | undefined, counter: Counter, key: number): ReactNode {
  if (!words) return text;
  return pieces(text, words, counter).map((p, n) =>
    p.on ? (
      <mark key={`${key}-${n}`} data-changed className={MARK}>
        {p.text}
      </mark>
    ) : (
      <span key={`${key}-${n}`}>{p.text}</span>
    ),
  );
}

function Inlines({ inlines, words }: { inlines: Inline[]; words?: boolean[] | null }) {
  const counter: Counter = { index: 0, inWord: false };
  return (
    <>
      {inlines.map((i, n) => {
        if (i.type === "gap") {
          // A5: every [Needs input] marker is highlighted (text, not colour alone). Its words still count.
          if (words) pieces(i.text, [], counter);
          return (
            <mark key={n} data-gap className="rounded bg-sun-tint px-1 font-sans text-[0.88em] font-semibold text-sun-ink">
              {i.text}
            </mark>
          );
        }
        const body = marked(i.text, words, counter, n);
        return i.type === "bold" ? (
          <strong key={n} className="font-semibold text-ink">
            {body}
          </strong>
        ) : (
          <span key={n}>{body}</span>
        );
      })}
    </>
  );
}

/**
 * A paragraph or list item that changed since the approver's comment. With word detail, only the
 * new words are marked; without it (a new paragraph, or words only removed), all of it is.
 */
function Unit({ inlines, change }: { inlines: Inline[]; change: boolean[] | null | undefined | false }) {
  if (change === false || change === undefined) return <Inlines inlines={inlines} />;
  if (change === null) {
    return (
      <mark data-changed className={MARK}>
        <span className="sr-only">Changed: </span>
        <Inlines inlines={inlines} />
      </mark>
    );
  }
  return (
    <>
      <span className="sr-only">Changed, new words highlighted: </span>
      <Inlines inlines={inlines} words={change} />
    </>
  );
}

/**
 * Renders a section body. React escapes all text, so nothing from the model can inject HTML.
 * `document` sets it as the proposal itself (Newsreader, paper); the default is the app's text style.
 * `changed` maps each changed paragraph or list item (see changedUnitDetails) to its new words,
 * or to null to highlight all of it.
 */
export function MarkdownView({
  source,
  className,
  large = false,
  document = false,
  changed,
}: {
  source: string;
  className?: string;
  large?: boolean;
  document?: boolean;
  changed?: Map<string, boolean[] | null>;
}) {
  const blocks = parseMarkdown(source);
  const changeOf = (inlines: Inline[]): boolean[] | null | false => {
    if (!changed?.size) return false;
    const key = unitText(inlines);
    return changed.has(key) ? (changed.get(key) ?? null) : false;
  };
  const wrap = (inlines: Inline[]): ReactNode => <Unit inlines={inlines} change={changeOf(inlines)} />;
  return (
    <div
      className={cn(
        "flex flex-col gap-3 text-soft",
        large && "gap-4 text-[17px] leading-[1.65]",
        document && "gap-3 font-serif text-[17.5px] leading-[1.65] text-[#25323B]",
        className,
      )}
    >
      {blocks.map((b, n) => {
        if (b.type === "heading") {
          return (
            <h4 key={n} className={cn("font-semibold text-ink", document ? "mt-1 font-serif text-[19px]" : "text-base")}>
              {wrap(b.inlines)}
            </h4>
          );
        }
        if (b.type === "list") {
          const List = b.ordered ? "ol" : "ul";
          return (
            <List key={n} className={cn("flex flex-col gap-1.5 pl-5", b.ordered ? "list-decimal" : "list-disc marker:text-primary")}>
              {b.items.map((item, k) => (
                <li key={k} className="pl-1">
                  {wrap(item)}
                </li>
              ))}
            </List>
          );
        }
        return <p key={n}>{wrap(b.inlines)}</p>;
      })}
    </div>
  );
}
