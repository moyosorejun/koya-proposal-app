# Design build plan: Koya Studio in the real app (before Phase 3)

Status: **built 31 Dec (commits 04b6cde to bcadb3e), not pushed; waiting for Mo's click-through.** Signed-in screenshots wait for the E2E logins in `.env.local`. The look is fixed by `docs/design/koya-studio-mockup.html` (v3, D45 plus Mo's 30 Dec feedback). This plan builds it into the app as an upgrade, not a reskin: the motion, the user flow and the states as well as the colours.

## What v3 is

- **Layout** (Koya Studio):
  - a left sidebar;
  - the proposal shown as a centred document on a soft paper tint, with contents in a top-bar menu;
  - one action area per screen;
  - roles beside every name.
- **Colours** (Koya Studio teal, the D45 scheme; Mo chose it over Ocean on 30 Dec after seeing both): these replace the Ocean values in `lib/ui/tokens.ts`, and the contrast tests are updated to match.
  - Primary deep teal `#0D4651`, on a warm canvas `#F6F5F1` with paper `#FDFCF7`.
  - Soft teal, amber, green and blue figure cards; matching soft client tiles.
  - Status as a soft pill with a dot (amber waiting, red changes or failure, green approved, teal sent).
- **Progress dashes** (from Mo's Ocean screenshot, now in teal): 4 steps per proposal (drafted, ready, approved, sent). The last dash turns red on a failure.
- **Type:**
  - Newsreader (serif) for page titles and the proposal document;
  - Hanken Grotesk for the tool.
  - Funnel Display is dropped.

## Upgrades beyond the colours

**Motion.** Every item below is switched off for "reduce motion".
- Figures count up once on load.
- Progress dashes fill one after another.
- Rows fade in.
- Hovering a row swaps the time for the next action ("Review", "Send", "Retry").
- **Approval seal stamps** onto the document cover when an approver approves. This is the app's signature moment.
- Toasts slide in.
- Skeletons are shaped like the real content.

**User flow**
1. **Role-aware "Waiting on you" strip** on the dashboard. Each role sees its own message:
   - **Approver:** "Koya Operations is ready for approval", with a Review and approve button.
   - **Salesperson:** "Ada requested changes on Northwind", or "Harbour Hotels is approved, send it".
   - If nothing is waiting, the strip is hidden.
2. **Approvals** in the sidebar, with a count, opens the dashboard filtered to "Awaiting approval". It is a real link, not a separate page to maintain.
3. **The editor's top bar** always shows who you are and your role: "Reviewing as Ada Okoye · Approver" or "Editing as Jordan Ellis · Salesperson". The main action sits next to it.
4. **"Changed since your comment"** tags and highlights on resubmitted sections. They come from the section versions saved after the last change request, so this is real data, not decoration.
5. **Generating state:** the document shows its 7 section headings as skeleton lines with the elapsed seconds. It is honest: it does not pretend to show progress per section.
6. **Intake form:**
   - 3 steps (Client, Project, Commercials) with a progress bar.
   - A hint and a realistic example on every field.
   - A "Tip: Win+H to dictate" note on the long fields (D47).
   - The existing readiness check.
7. **Dashboard figures use real data**, pulled forward from Phase 4 (A21): open drafts, awaiting approval (oldest wait), sent this week (opened by the client), and intake to sent (average).

## Files

| Area | Files |
|---|---|
| Tokens and fonts | `app/globals.css`, `lib/ui/tokens.ts` (+ status pill and dash colours, paper tint), `lib/ui/contrast.test.ts` (new pairs), `app/layout.tsx` (Newsreader in, Funnel Display out) |
| Shell | `app/(app)/layout.tsx`, new `components/shell/sidebar.tsx` (sidebar plus mobile top bar), `components/shell/nav-items.ts` (Approvals with count; Standard terms stays hidden until Phase 3, D27) |
| Components | new `progress-dashes.tsx`, `figure-card.tsx`, `count-up.tsx` (client), `waiting-strip.tsx`, `role-line.tsx`; update `status-chip.tsx` (pill with dot), `approval-seal.tsx` (stamp motion), `skeleton.tsx`, `toast.tsx` (slide), `button.tsx`, `field.tsx` (example text), `empty-state.tsx` (paper-stack art) |
| Dashboard | `app/(app)/proposals/page.tsx` (greeting, figures, waiting strip, tabs via `?tab=`, table with tiles, dashes and quick action), new `lib/proposal/dashboard.ts` (figures and strip queries, unit-tested) |
| Editor | `app/(app)/proposals/[id]/page.tsx`, `actions-panel.tsx` (moves into the top bar), `section-card.tsx` (in-document section with Edit on hover), new `contents-menu.tsx`, `review-rail.tsx`; "changed since" from `section_versions` |
| Intake | `app/(app)/proposals/new/intake-form.tsx` (3 steps, hints, examples), `lib/intake.ts` (example text next to the labels) |
| Login | `app/login/page.tsx` (ink panel with gliding covers, using sample company names on login because no client data may show before sign-in) |
| Client page and PDF | `app/p/[token]/page.tsx` (same serif document and seal), `lib/pdf/proposal-pdf.tsx` (serif headings, same colours) |
| Kit and docs | `app/(app)/ui-kit/page.tsx` (every new part in every state), `docs/08-ui-ux.md` (Koya Studio section replaces Ocean), `docs/decisions.md` (D48 to D51), fix log as needed |

No database change: the figures, strip and "changed since" all read existing tables.

## Edge cases

None are closed by this pass, but it must not break any that are already Tested. Every screen keeps its loading, empty, error and disabled states (08). The unit tests cover:
- the dashboard queries (figures, waiting strip per role);
- the dashes step mapping for all 9 statuses;
- "changed since" detection;
- contrast for every new colour pair.

## How I will check it

1. Gates on every commit: lint, typecheck, tests, build, secrets, no em dashes.
2. Screenshots of the public pages (login, client page, not found) at 1440 and 375.
3. **Signed-in pages:** I could not sign in on 29 Dec. To check the dashboard and editor myself, I would use a Playwright script that signs in **through the real login form**, using test-account credentials that Mo adds to `.env.local`. The variables would be `E2E_SALES_EMAIL`, `E2E_SALES_PASSWORD`, `E2E_APPROVER_EMAIL` and `E2E_APPROVER_PASSWORD`. I never read the file and never print the values; the script loads them itself. This touches secrets, so it needs Mo's OK. Without it, Mo takes the signed-in screenshots.
4. Push when Mo has clicked through. Then Phase 3.

## Commits (in order)

1. Tokens, fonts, contrast tests, components and kit page.
2. Shell and dashboard (with real figures).
3. Editor (top bar, document, rail, seal stamp, "changed since").
4. Intake form (3 steps, hints).
5. Login, client page and PDF.
6. Docs and screenshots.
