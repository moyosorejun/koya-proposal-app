// The "Koya Studio" design tokens (D45, teal scheme chosen by Mo on 30 Dec over Ocean), as plain values.
// app/globals.css holds the same values for Tailwind; lib/ui/contrast.test.ts checks
// that every text/background pair here passes WCAG AA. Change both files together.
// Visual source of truth: docs/design/koya-studio-mockup.html.

export const colors = {
  ink: "#16222B",
  soft: "#3B4852",
  faint: "#4D5963",
  page: "#F6F5F1", // warm canvas behind everything
  surface: "#FFFFFF",
  paper: "#FDFCF7", // the proposal document's slightly warm paper tint
  line: "#E7E9EB",
  lineStrong: "#D9DDE0",
  // D28: input outlines. "line" is fine for dividers, but an input's outline must reach 3:1 (WCAG 1.4.11).
  field: "#7F8A93",
  primary: "#0D4651", // deep teal: buttons, links, active nav, the seal
  primaryInk: "#0A3841", // hover and pressed
  tint: "#E9F1F2",
  sun: "#B7791F", // amber dot and gap markers in the contents menu
  sunTint: "#FBF4E6",
  sunInk: "#8F5D14",
  mint: "#EBF5EF",
  mintInk: "#24654A",
  bad: "#FBEDEA",
  badInk: "#A33A2A",
  blueTint: "#ECF2FA",
  blueInk: "#2D5894",
  draft: "#EEF0F1",
  mark: "#FFF1C7", // "changed since your comment" highlight
  onPrimaryFaint: "#C9DCDF", // small text on the teal "Waiting on you" strip and login panel
  white: "#FFFFFF",
} as const;

/** Variant pairs for client tiles and section numbers, in their cycling order. */
export const variants = {
  blue: { bg: "#E9F1F2", fg: "#0D4651" },
  sun: { bg: "#FBF4E6", fg: "#8F5D14" },
  mint: { bg: "#EBF5EF", fg: "#24654A" },
  lilac: { bg: "#F1EEF9", fg: "#5A4A9C" },
} as const;

export type VariantName = keyof typeof variants;
export const VARIANT_ORDER: VariantName[] = ["blue", "sun", "mint", "lilac"];

/** The four dashboard figure cards: soft tint, a hairline edge in the same hue, and the text colour. */
export const figureTones = {
  teal: { bg: "#EAF3F4", edge: "#D3E5E7", fg: "#0D4651" },
  amber: { bg: "#FBF4E6", edge: "#F0E0BF", fg: "#8F5D14" },
  green: { bg: "#EBF5EF", edge: "#D2E8DB", fg: "#24654A" },
  blue: { bg: "#ECF2FA", edge: "#D5E2F3", fg: "#2D5894" },
} as const;
export type FigureTone = keyof typeof figureTones;

/** Chip tones (background + text): soft pills with a dot, as in the mockup. */
export const chipTones = {
  neutral: { bg: colors.draft, fg: colors.soft },
  info: { bg: colors.blueTint, fg: colors.blueInk },
  attention: { bg: colors.sunTint, fg: colors.sunInk },
  lilac: { bg: variants.lilac.bg, fg: variants.lilac.fg },
  approved: { bg: colors.mint, fg: colors.mintInk },
  success: { bg: colors.tint, fg: colors.primary },
  bad: { bg: colors.bad, fg: colors.badInk },
} as const;

export type ChipTone = keyof typeof chipTones;
