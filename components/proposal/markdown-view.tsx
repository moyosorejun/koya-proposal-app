import { cn } from "@/lib/cn";
import { parseMarkdown, type Inline } from "@/lib/markdown";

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
          <mark key={n} className="rounded bg-sun-tint px-1 font-semibold text-sun-ink">
            {i.text}
          </mark>
        ) : (
          <span key={n}>{i.text}</span>
        ),
      )}
    </>
  );
}

/** Renders a section body. React escapes all text, so nothing from the model can inject HTML. */
export function MarkdownView({ source, className, large = false }: { source: string; className?: string; large?: boolean }) {
  const blocks = parseMarkdown(source);
  return (
    <div className={cn("flex flex-col gap-3 text-soft", large && "gap-4 text-[17px] leading-[1.65]", className)}>
      {blocks.map((b, n) => {
        if (b.type === "heading") {
          return (
            <h4 key={n} className="font-display text-base font-semibold text-ink">
              <Inlines inlines={b.inlines} />
            </h4>
          );
        }
        if (b.type === "list") {
          const List = b.ordered ? "ol" : "ul";
          return (
            <List key={n} className={cn("flex flex-col gap-1.5 pl-5", b.ordered ? "list-decimal" : "list-disc marker:text-primary")}>
              {b.items.map((item, k) => (
                <li key={k}>
                  <Inlines inlines={item} />
                </li>
              ))}
            </List>
          );
        }
        return (
          <p key={n}>
            <Inlines inlines={b.inlines} />
          </p>
        );
      })}
    </div>
  );
}
