// The "Ocean" design tokens from docs/08-ui-ux.md, as plain values.
// app/globals.css holds the same values for Tailwind; lib/ui/contrast.test.ts checks
// that every text/background pair here passes WCAG AA. Change both files together.

export const colors = {
  ink: "#0E1A3D",
  soft: "#4A5578",
  faint: "#616A88",
  page: "#F6F7FB",
  surface: "#FFFFFF",
  line: "#E4E7F0",
  // D28: input outlines. "line" is 1.24:1 on white (fine for dividers), but an input's
  // outline must reach 3:1 (WCAG 1.4.11), so inputs use this darker grey-blue.
  field: "#828AA6",
  primary: "#2648E8",
  primaryInk: "#1B37C2",
  tint: "#EDF1FF",
  sun: "#FFB547",
  sunTint: "#FFF4DE",
  sunInk: "#7A4E00",
  mint: "#E3F6EE",
  mintInk: "#11734F",
  bad: "#FDECEC",
  badInk: "#B3242B",
  draft: "#EEF0F4",
  white: "#FFFFFF",
} as const;

/** Variant pairs for stat cards, avatars and section numbers, in their cycling order. */
export const variants = {
  blue: { bg: "#E6EDFF", fg: "#1B37C2" },
  sun: { bg: "#FFF1D6", fg: "#7A4E00" },
  mint: { bg: "#DDF5EE", fg: "#0B6B4F" },
  lilac: { bg: "#EEEAFF", fg: "#4B3CC4" },
} as const;

export type VariantName = keyof typeof variants;
export const VARIANT_ORDER: VariantName[] = ["blue", "sun", "mint", "lilac"];

/** Chip tones (background + text), as in the 08 status chip table. */
export const chipTones = {
  neutral: { bg: colors.draft, fg: colors.soft },
  info: { bg: colors.tint, fg: colors.primaryInk },
  attention: { bg: colors.sunTint, fg: colors.sunInk },
  lilac: { bg: variants.lilac.bg, fg: variants.lilac.fg },
  approved: { bg: colors.ink, fg: colors.white },
  success: { bg: colors.mint, fg: colors.mintInk },
  bad: { bg: colors.bad, fg: colors.badInk },
} as const;

export type ChipTone = keyof typeof chipTones;
