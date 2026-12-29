# 08. UI and UX

The interface is graded as much as the logic: the app link is opened by the grader, and the Loom is mostly screens. This doc sets the look and the screens so every phase builds them once, properly, instead of a plain version that gets restyled on Thursday.

**Rule:** functionality is never "done" with an unstyled screen. From Phase 1b on, every screen a phase touches is built in this design, with its loading, empty, error and disabled states.

## Direction

An internal sales tool for Koya Talent that feels calm, fast and trustworthy, plus one client-facing page that feels like a premium document.

- **Same family as my Week 2 dashboard** (same company, same ops team): the palette and fonts below come from it, so the two projects look like one product line.
- **Numbers and status first, text second** (instructor feedback on Week 2): cards and chips up top, a one-line summary, detail one click away.
- **Every AI output is labelled and checked** (a Week 2 strength): "AI draft" badge, fact-check count, gaps count, never presented as final until a human approves.
- **Every disabled button says why** ("Send is locked until an approver signs off", "Fix 2 gaps to submit"). No dead buttons, no silent failures.

## Tokens (Tailwind v4 `@theme` in `app/globals.css`)

| Token | Value | Use |
|---|---|---|
| page | `#FAFAFA` | App background |
| surface | `#FFFFFF` | Cards, panels |
| ink | `#1C1C1C` | Main text |
| soft | `#474747` | Secondary text |
| faint | `#6E6E6E` | Labels, timestamps |
| rule | `rgba(0,0,0,.11)` | Borders, dividers |
| wash | `#F1F1EF` | Subtle fills, table header |
| accent | `#E0457B` | Primary actions, focus ring, the one highlight per screen |
| blue / blue-ink | `#D3E6F7` / `#1E5B91` | Info, "approved", "sent" |
| yellow / yellow-ink | `#FBEFB8` / `#7A5A00` | Needs attention: gaps, pending approval |
| pink / pink-ink | `#F9D9E5` / `#A42F62` | Changes requested |
| bad / bad-bg | `#C1203F` / `#FCE8EC` | Failed, errors, TEST MODE banner |

Fonts via `next/font/google`: **Bricolage Grotesque** (600/700) for headings and big numbers, **Geist** (400/500/600) for everything else. Numbers use tabular figures.

Shape: radius 10px on cards, 8px on inputs and buttons, 999px on chips. Shadows only on dialogs and the sticky action bar. Spacing on a 4px grid. Body 15px, line height 1.55. Max reading width 68ch on the client page.

## Status chips (one look everywhere)

| Status | Chip |
|---|---|
| draft | wash / soft |
| generating | blue, with a slow pulse dot and elapsed seconds |
| generation_failed | bad |
| in_review | wash / ink |
| pending_approval | yellow |
| changes requested (in_review with an open comment) | pink |
| approved | blue |
| sending | blue, pulse dot |
| sent | blue-ink filled |
| send_failed | bad; "uncertain" deliveries add "may have been sent" |
| viewed by client (see 09) | small eye icon + "Viewed 2h ago" next to the sent chip |

## Screens

### Shell (signed in)
Top bar: "Koya Proposals", nav (Proposals, New proposal, Health for admins), user name + role chip, Sign out. TEST MODE armed → full-width red banner under the top bar on every page.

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
