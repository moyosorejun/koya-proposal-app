# 08. UI and UX

The interface is graded as much as the logic: the app link is opened by the grader, and the Loom is mostly screens. This doc sets the look and the screens so every phase builds them once, properly, instead of a plain version that gets restyled on Thursday.

**Rule:** functionality is never "done" with an unstyled screen. From Phase 1b on, every screen a phase touches is built in this design, with its loading, empty, error and disabled states.

> **31 Dec: Koya Studio is built (D45, D48 to D51).** The source of truth for the look is `docs/design/koya-studio-mockup.html` (v3 in teal) and the tokens in `app/globals.css` and `lib/ui/tokens.ts`. The admin-only `/ui-kit` page shows every part in every state. The Ocean sections below are kept for history only.
>
> **30 Dec update (D40, D45):** the look below ("Ocean") is being replaced by **Koya Studio**, signed off by Mo as `docs/design/koya-studio-mockup.html` (v2.1). Where they differ, the mockup wins: ink on white with one brand teal, status as a dot plus a word, a serif (Newsreader) for the proposal document and Hanken Grotesk for the tool, a soft paper tint on the document, a left sidebar, figures as softly tinted cards, roles beside every name, gliding proposal covers on login and dashboard. The states rules in this document (loading, empty, error, disabled) still apply.

## Direction: "Ocean", friendly and polished (approved by Mo, 29 Dec)

The approved mockup is the Design canvas "Koya Proposals look and feel" (dashboard + client page, Ocean colourway). Build to match it. It was shaped by looking at how proposal tools are marketed (Prospero, PandaDoc, Qwilr): light, trustworthy, approachable, with colour used to sort information, not to decorate.

Signature elements (these make it ours):
1. **Soft colour-coded number cards.** Each stat card has its own light shade (blue, sun, mint, lilac) with matching dark text and a white icon tile. Numbers first, in Funnel Display.
2. **The journey rail.** Four small segments per proposal (Draft, In review, Awaiting approval, Sent): done = primary blue, not reached = line grey, a failed step = bad red. Shown in each dashboard row and, larger with labels, in the editor header.
3. **The approval seal.** A circular "APPROVED · Koya Talent · date" stamp, slightly rotated, solid ring plus a dashed outer ring, in primary blue. Shown only on approved and sent proposals (editor header, client page cover); gone the moment approval is cleared.
4. **Brand-blue action card.** The approver's "Waiting on you" card is solid primary blue with white text and a dashed sun-yellow ring in the corner.
5. **Lowercase wordmark** `koya.proposals` with the dot in primary blue; the client page shows "Koya Talent".
6. **Client page cover:** pale blue band, large client name, two thin concentric circles at the top right, numbered sections in rounded colour-coded squares, primary-blue contact footer.

Rules:
- **Numbers and status first, text second** (Week 2 feedback): number cards, a one-line summary, detail one click away.
- **Every AI output is labelled and checked:** "AI draft" badge, fact-check count, gaps count.
- **Every disabled button says why.** No dead buttons, no silent failures.
- Sentence case everywhere (no ALL-CAPS buttons; the seal is the one exception). No gradients, no glass effects, no emoji. Light shadows only on primary buttons, cards that lift (1px border + very soft shadow) and dialogs.
- Geometric accents (circles, dashed rings) only on the client cover, login, empty states and the "Waiting on you" card.

## Tokens (Tailwind v4 `@theme` in `app/globals.css`)

| Token | Value | Use |
|---|---|---|
| ink | `#0E1A3D` | Headings, main text |
| soft | `#4A5578` | Secondary text |
| faint | `#616A88` | Labels, timestamps, placeholders |
| page | `#F6F7FB` | App background, table header row |
| surface | `#FFFFFF` | Cards, panels, inputs |
| line | `#E4E7F0` | Borders, dividers, unreached rail steps |
| primary | `#2648E8` | Primary buttons (white text 6.6:1), links, rail done steps, seal, brand card |
| primary-ink | `#1B37C2` | Primary-coloured text on tints, active nav text |
| tint | `#EDF1FF` | Active nav pill, neutral-info chips, client cover band |
| sun / sun-tint / sun-ink | `#FFB547` / `#FFF4DE` / `#7A4E00` | Needs attention: gaps, awaiting approval; decorative ring |
| mint / mint-ink | `#E3F6EE` / `#11734F` | Sent, success |
| bad / bad-ink | `#FDECEC` / `#B3242B` | Failed, errors, TEST MODE banner |

**Variant shades** (for colour-coding stat cards, avatars and section numbers, always used in these pairs, cycling in this order):

| Pair | Background | Text and icon |
|---|---|---|
| blue | `#E6EDFF` | `#1B37C2` |
| sun | `#FFF1D6` | `#7A4E00` |
| mint | `#DDF5EE` | `#0B6B4F` |
| lilac | `#EEEAFF` | `#4B3CC4` |

**Input outline (D28):** inputs use `field` `#828AA6` (3.4:1 on white), because `line` is too faint for an input outline (WCAG asks 3:1); `line` stays for dividers and card borders.

Every text/background pair must pass WCAG AA (4.5:1 body text, 3:1 large text and UI outlines); a unit test checks all pairs in these two tables and the chip tones.

Fonts via `next/font/google`: **Funnel Display** (600, 800) for headings, big numbers, the wordmark and the seal; **Hanken Grotesk** (400, 500, 600) for UI and body text. No Inter, Geist, Poppins or Bricolage. Numbers use tabular figures.

Shape: radius 14px on stat cards, 16px on panels, 10px on buttons and inputs, 999px on chips, 10px on avatars and section-number squares. Spacing on a 4px grid. Body 15px (client page 17px), line height 1.5 (client page 1.65). Content max width 1280px in the app, 760px on the client page.

## Status chips (one look everywhere: dot + label, 13px, 600 weight)

| Status | Chip |
|---|---|
| draft | `#EEF0F4` / soft |
| generating | tint / primary-ink, pulsing dot, elapsed seconds |
| generation_failed | bad / bad-ink |
| in_review | tint / primary-ink ("In review") |
| pending_approval | sun-tint / sun-ink ("Awaiting approval") |
| changes requested (in_review with an open comment) | lilac pair ("Changes requested") |
| approved | ink fill / white text, plus the seal in the header |
| sending | tint / primary-ink, pulsing dot |
| sent | mint / mint-ink, with "Viewed 2h ago" under it once the client opens it (A23) |
| send_failed | bad / bad-ink; "uncertain" deliveries add "May have been sent" |

Under each chip in lists: one short line of context in faint text ("2 gaps to fill", "SMTP timeout, retry ready").

## Screens

### Shell (signed in)
Top bar: the `koya.proposals` wordmark, nav (Proposals, New proposal, Health for admins), user name + role chip, Sign out. TEST MODE armed → full-width red banner under the top bar on every page.

### Dashboard `/proposals`
```
[ Open drafts 4 ] [ Awaiting approval 2 ] [ Sent this week 3 ] [ Avg intake→sent 41 min ] [ AI cost this week $0.84 ]
One-line summary built from numbers (no AI call): "2 proposals are waiting on approval; the oldest for 3 hours."
[ All | Drafts | Needs my approval | Sent | Failed ]                         [ + New proposal ]
Client · Company      Status chip      Owner      Updated      Gaps/flags      →
```
Each card filters the list. Approvers default to "Needs my approval". Empty state: what the page is for + the New proposal button.

### New proposal `/proposals/new`
Two columns on desktop, one on mobile.
- Left: the 11 fields grouped as **Client** (name, email, company, date of call, salesperson), **The project** (needs, scope, goals, services), **Commercials** (timeline, pricing). Field-level errors, character counts near limits.
- Right: **Supporting material** (paste box + file drop, accepted types and size shown) and a live **Readiness** list: each thin or missing field shown as a yellow line, so the salesperson sees gaps before paying for a generation.
- Duplicate warning (E38) appears inline when client email + company match an open proposal, with a link to it.
- Primary button "Generate proposal". If gaps exist → a check dialog: "Pricing and timeline are missing. Fill them in, or generate with gaps marked?"

### Proposal editor `/proposals/[id]`
```
Header: Client · Company   [status chip]   AI draft · 0 flags · 2 gaps         [primary action for my role]
┌ Sections ──────┐ ┌ Section card ─────────────────────────────┐ ┌ Readiness ─────────┐
│ Introduction ● │ │ ## Pricing                     v3 · AI    │ │ 2 gaps to fill     │
│ Scope          │ │ text with [Needs input: …] highlighted    │ │ 1 fact flag        │
│ Approach       │ │ [Edit] [Regenerate ▾] [History]           │ │ Submit locked: why │
│ Deliverables   │ └───────────────────────────────────────────┘ ├ Activity ──────────┤
│ Timeline       │                                               │ timeline of events │
│ Pricing ●      │                                               └────────────────────┘
│ Next steps     │
```
- Dots in the section list: yellow = gap, red = fact flag, none = clean.
- Regenerate opens a small box for an instruction ("shorter", "mention the onboarding call"), shows a skeleton only on that section, keeps the rest readable.
- History shows versions with source (AI / edit / restore), who, when, and a Restore button.
- Fact flags show the value, the section, and "not found in the intake or supporting material", with Dismiss (reason required).
- Primary action by role and status: Submit for approval / Approve / Request changes / Send to client / Retry send.

### Send dialog
Recipient, subject, link preview, PDF name. The uncertain case (E39) adds a required tick box: "I checked the koyaops Sent folder and it was not sent."

### Client page `/p/[token]`
The showpiece. Document layout, no app chrome: Koya Talent wordmark, "Proposal for {client}", prepared by, date, then the 6 numbered sections of the template with generous spacing (see "Document structure" below), pricing as a clean table when the input has line items, a Download PDF button, and a short "Questions? Reply to {salesperson}" footer. Must look excellent on a phone. Wrong or revoked token → a plain, polite page that leaks nothing.

### Document structure (client page and PDF)

The app **stores 7 sections** (as in `03-architecture.md` and the database). The client page and the PDF **render them the way `brief/assets/proposal-template.md` does: 6 numbered sections**, where section 2 holds two of the stored sections as sub-headings:

| Rendered | Stored section key |
|---|---|
| 1. Introduction | `introduction` |
| 2. Proposed Solution | (heading only) |
| &nbsp;&nbsp;&nbsp;Project Scope (sub-heading) | `project_scope` |
| &nbsp;&nbsp;&nbsp;Recommended Approach (sub-heading) | `recommended_approach` |
| 3. Deliverables | `deliverables` |
| 4. Timeline | `timeline` |
| 5. Pricing | `pricing` |
| 6. Next Steps | `next_steps` |

The editor keeps 7 separate section cards, because each one is edited, regenerated and versioned on its own. The section list in the editor shows Project Scope and Recommended Approach grouped under "Proposed Solution".

### Health `/admin/health` (admin only)
Cards: Database, Claude key present, SMTP reachable, last watchdog run, TEST MODE switches with the 15-minute expiry visible.

## States every screen must have

- **Loading:** skeletons shaped like the content, not spinners on blank pages. Generation shows elapsed seconds.
- **Empty:** says what goes here and offers the next action.
- **Error:** what happened, what to do next, and a Retry when retrying is safe. Never "Something went wrong".
- **Disabled:** the reason, next to the button.
- **Success:** a short toast using the same verb as the button ("Sent", "Approved").

## Quality floor

Keyboard focus visible (accent ring), labels on every input, colour never the only signal (chips have text), contrast AA, respects reduced motion, works at 375px wide for the dashboard and client page, the editor usable on a laptop at 1280px.

## How we check it

At the end of each phase: screenshots of every changed screen at 1280px and 375px, compared against this doc, before the phase is marked done.
