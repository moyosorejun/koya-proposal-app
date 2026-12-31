import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { changedUnitDetails } from "@/lib/proposal/editor-view";
import { MarkdownView } from "./markdown-view";

const marks = (html: string) => [...html.matchAll(/<mark data-changed="[^"]*"[^>]*>(.*?)<\/mark>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));

function render(before: string, after: string) {
  const changed = new Map(changedUnitDetails(before, after).map((u) => [u.text, u.words]));
  return renderToStaticMarkup(<MarkdownView source={after} changed={changed} />);
}

describe("MarkdownView changed-word highlight", () => {
  it("marks just the added words, as one run", () => {
    expect(marks(render("Our fee is 15% of base salary.", "Our fee is 15% of base salary, excluding VAT."))).toEqual(["salary, excluding VAT."]);
  });

  it("keeps words in line across bold text and [Needs input] markers", () => {
    const html = render("Fee is **15%** of salary. [Needs input: term]", "Fee is **15%** of salary, excluding VAT. [Needs input: term]");
    expect(marks(html)).toEqual(["salary, excluding VAT."]);
    expect(html).toContain("data-gap");
  });

  it("marks a whole new paragraph", () => {
    expect(marks(render("Intro.", "Intro.\n\nBrand new line."))).toEqual(["Changed: Brand new line."]);
  });

  it("escapes text: nothing from the model becomes HTML", () => {
    const html = render("Hi.", "Hi <img src=x onerror=alert(1)> there.");
    expect(html).not.toContain("<img");
  });
});
