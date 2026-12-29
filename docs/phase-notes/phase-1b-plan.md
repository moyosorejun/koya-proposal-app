# Phase 1b plan: UI foundation (written 29 Dec evening, built without waiting, per `docs/handoff-tonight.md`)

## Why

Phase 1 works, but its screens use default grey styles. `08-ui-ux.md` (rewritten 29 Dec with the approved "Ocean" direction) sets one look for the whole app. Phase 1b builds that look once, as design tokens and reusable components, and restyles the two screens that exist (login and the empty dashboard). Phase 2 then builds every new screen from these parts.

Requirement IDs: no new R or A IDs; this implements `08-ui-ux.md` (D25, D27). Edge cases: none assigned (05 and 10 say "UI only").

## What gets built

### Tokens and fonts
- `app/globals.css`: Tailwind v4 `@theme` with every Ocean token (ink, soft, faint, page, surface, line, primary, primary-ink, tint, sun / sun-tint / sun-ink, mint / mint-ink, bad / bad-ink) and the four variant pairs (blue, sun, mint, lilac). Radius tokens (stat card 14px, panel 16px, control 10px). Body 15px, line height 1.5. Global `:focus-visible` ring in primary. Reduced motion stops the pulse.
- One extra token, `field` (input outline). The 08 `line` colour is 1.24:1 on white: fine for dividers, but WCAG asks 3:1 for an input's outline, so inputs get a darker outline that passes (D28).
- `app/layout.tsx`: Funnel Display (600, 800) and Hanken Grotesk (400, 500, 600) via `next/font/google`; Geist removed.

### Helpers
- `lib/cn.ts` (class names), `lib/status.ts` (the 9 statuses, label and tone for each), `lib/ui/contrast.ts` (WCAG contrast maths) and `lib/ui/tokens.ts` (the token values, the single source the contrast test checks).

### Components (`components/ui/`)
Button (primary, secondary, ghost, danger; disabled reason shown next to it; `ButtonLink`), StatusChip (dot + label, all 08 tones, pulse for generating/sending, "Changes requested" and "May have been sent" variants, optional detail line), Chip, Card, Field (label, input or textarea, hint, error, character count from 80% of the limit), PasswordField (the eye toggle), Dialog (native `<dialog>`, focus trap and Escape for free), Toast (success toasts close after 4 s; **error toasts stay until closed**), EmptyState (with a geometric accent), Skeleton, Alert (what happened, what to do, optional Retry), Wordmark (`koya.proposals`), JourneyRail (4 segments, 08 signature 2), ApprovalSeal (08 signature 3).

### Shell and screens
- Top bar: wordmark, nav (only links whose page exists: Proposals now, New proposal from Phase 2, Health from Phase 4), name, role chip, Admin chip, Sign out. Space for the TEST MODE banner. Stacks cleanly at 375px.
- Login: centred card on the page colour with the geometric accent (dashed ring), wordmark, fields, full-width primary button, alert on error, skeleton while loading.
- Dashboard (empty): heading, skeleton rows while loading, Alert with Retry on error, EmptyState with the next action.
- Error boundary and no-access page restyled (no "Something went wrong").
- `/ui-kit` (admin only): every component in every state, for checking and screenshots (D27).

### Tests
- `lib/ui/contrast.test.ts`: every text/background pair in the 08 token tables, the variant pairs and every chip tone pass AA (4.5:1 text, 3:1 large text and outlines).
- `components/ui/ui.test.tsx`: Button disabled reason, chips for every status, Field error and count, EmptyState (server render in the node test runner, no new packages).

## Checks before the final 1b commit
Lint, typecheck, tests, build, secret scan, no em dashes. Screenshots of login and the dashboard at 1280px and 375px (headless Chrome through `playwright-core` installed in the scratch folder, not the project), reviewed by Claude against 08 before committing.
