import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { parseMarkdown, type Inline } from "@/lib/markdown";
import { unitText } from "@/lib/proposal/editor-view";

function Inlines({ inlines }: { inlines: Inline[] }) {
  return (
    <>
      {inlines.map((i, n) =>
        i.type === "bold" ? (
          <strong key={n} className="font-semibold text-ink">
            {i.text}
          </strong>
        ) : i.type === "gap" ? (
          // A5: every [Needs input] marker is highlighted (text, not colour alone).
          <mark key={n} data-gap className="rounded bg-sun-tint px-1 font-sans text-[0.88em] font-semibold text-sun-ink">
            {i.text}
          </mark>
        ) : (
          <span key={n}>{i.text}</span>
        ),
      )}
    </>
  );
}

/** Wraps text that changed since the approver's comment in the yellow highlight. */
function Changed({ on, children }: { on: boolean; children: ReactNode }) {
  if (!on) return <>{children}</>;
  return (
    <mark data-changed className="rounded-[2px] bg-mark box-decoration-clone px-0.5 text-inherit">
      <span className="sr-only">Changed: </span>
      {children}
    </mark>
  );
}

/**
 * Renders a section body. React escapes all text, so nothing from the model can inject HTML.
 * `document` sets it as the proposal itself (Newsreader, paper); the default is the app's text style.
 * `changed` holds the paragraphs and list items to highlight (see changedUnits).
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
  changed?: Set<string>;
}) {
  const blocks = parseMarkdown(source);
  const isChanged = (inlines: Inline[]) => Boolean(changed?.size) && changed!.has(unitText(inlines));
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
              <Changed on={isChanged(b.inlines)}>
                <Inlines inlines={b.inlines} />
              </Changed>
            </h4>
          );
        }
        if (b.type === "list") {
          const List = b.ordered ? "ol" : "ul";
          return (
            <List key={n} className={cn("flex flex-col gap-1.5 pl-5", b.ordered ? "list-decimal" : "list-disc marker:text-primary")}>
              {b.items.map((item, k) => (
                <li key={k} className="pl-1">
                  <Changed on={isChanged(item)}>
                    <Inlines inlines={item} />
                  </Changed>
                </li>
              ))}
            </List>
          );
        }
        return (
          <p key={n}>
            <Changed on={isChanged(b.inlines)}>
              <Inlines inlines={b.inlines} />
            </Changed>
          </p>
        );
      })}
    </div>
  );
}
