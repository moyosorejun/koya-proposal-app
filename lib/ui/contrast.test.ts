import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast";
import { chipTones, colors, figureTones, variants } from "./tokens";

const TEXT = 4.5; // WCAG AA body text
const OUTLINE = 3; // WCAG AA large text and UI component outlines

describe("contrastRatio", () => {
  it("matches known values", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
  });
  it("refuses anything that is not #RRGGBB", () => {
    expect(() => contrastRatio("red", "#FFFFFF")).toThrow();
  });
});

describe("08 token pairs pass WCAG AA", () => {
  const textPairs: [string, string, string][] = [
    ["ink on surface", colors.ink, colors.surface],
    ["ink on page", colors.ink, colors.page],
    ["soft on surface", colors.soft, colors.surface],
    ["soft on page", colors.soft, colors.page],
    ["faint on surface", colors.faint, colors.surface],
    ["faint on page", colors.faint, colors.page],
    ["faint on tint", colors.faint, colors.tint],
    ["white on primary (primary button)", colors.white, colors.primary],
    ["primary on surface (links)", colors.primary, colors.surface],
    ["primary on page (links)", colors.primary, colors.page],
    ["primary-ink on tint (active nav)", colors.primaryInk, colors.tint],
    ["sun-ink on sun-tint", colors.sunInk, colors.sunTint],
    ["mint-ink on mint", colors.mintInk, colors.mint],
    ["bad-ink on bad", colors.badInk, colors.bad],
    ["bad-ink on surface (field errors)", colors.badInk, colors.surface],
    ["white on bad-ink (danger button, TEST MODE banner)", colors.white, colors.badInk],
    ["white on ink", colors.white, colors.ink],
    ["ink on paper (document text)", colors.ink, colors.paper],
    ["soft on paper", colors.soft, colors.paper],
    ["faint on paper (document eyebrows)", colors.faint, colors.paper],
    ["primary on paper (KOYA TALENT, seal)", colors.primary, colors.paper],
    ["primary on tint (active nav, sent pill)", colors.primary, colors.tint],
    ["ink on mark (changed text highlight)", colors.ink, colors.mark],
    ["sun-ink on mark", colors.sunInk, colors.mark],
    ["sun-ink on surface (changed-since label)", colors.sunInk, colors.surface],
    ["sun-ink on paper (changed-since label)", colors.sunInk, colors.paper],
    ["blue-ink on blue-tint (in review pill)", colors.blueInk, colors.blueTint],
    ["white on primary-ink (button hover)", colors.white, colors.primaryInk],
    ["on-primary-faint on primary (waiting strip, login panel)", colors.onPrimaryFaint, colors.primary],
    ["primary-ink on white (button on the waiting strip)", colors.primaryInk, colors.white],
    ["faint on draft (pill detail)", colors.faint, colors.draft],
  ];

  it.each(Object.entries(figureTones))("figure card %s (text and number on its tint)", (_name, { fg, bg }) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(TEXT);
  });

  it.each(textPairs)("%s", (_name, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(TEXT);
  });

  it.each(Object.entries(variants))("variant %s", (_name, { fg, bg }) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(TEXT);
  });

  it.each(Object.entries(chipTones))("chip tone %s", (_name, { fg, bg }) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(TEXT);
  });

  it("input outline reaches 3:1 on surface and page (D28)", () => {
    expect(contrastRatio(colors.field, colors.surface)).toBeGreaterThanOrEqual(OUTLINE);
    expect(contrastRatio(colors.field, colors.page)).toBeGreaterThanOrEqual(OUTLINE);
  });

  it("focus ring (primary) reaches 3:1 on surface and page", () => {
    expect(contrastRatio(colors.primary, colors.surface)).toBeGreaterThanOrEqual(OUTLINE);
    expect(contrastRatio(colors.primary, colors.page)).toBeGreaterThanOrEqual(OUTLINE);
  });
});

describe("app/globals.css matches lib/ui/tokens.ts", () => {
  const css = readFileSync(path.join(process.cwd(), "app/globals.css"), "utf8");
  const cssColour = (name: string) => css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`))?.[1]?.toUpperCase();
  const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

  it.each(Object.entries(colors).filter(([name]) => name !== "white"))("colour %s", (name, value) => {
    expect(cssColour(kebab(name))).toBe(value.toUpperCase());
  });

  it.each(Object.entries(variants))("variant %s", (name, { bg, fg }) => {
    expect(cssColour(`v-${name}`)).toBe(bg.toUpperCase());
    expect(cssColour(`v-${name}-ink`)).toBe(fg.toUpperCase());
  });
});
