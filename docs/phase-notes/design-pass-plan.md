# Design pass plan (before Phase 3)

Status: **direction signed off by Mo on 30 Dec (D45)**, as mockup v2.1 in `docs/design/koya-studio-mockup.html`. Where this plan and the mockup differ, the mockup wins (it replaced v1's navy bands, coral, floating shapes and gradient cards). Not yet built into the app.

## Why

Mo's review on 30 Dec: the app works but looks like an assignment, not a product. It is too grey and every screen has the same weight. Mo is drawing on three references:
- **Proposify:** the overall product feel. Their site could not be reached from here, so Mo will send screenshots.
- **GitBook marketing page:** the motion and atmosphere, not the colours. Diagonal navy band, small outlined shapes floating, stacked paper documents, cards overlapping the band.
- **GitBook editor UI:** light sidebar with a page tree, and a clean white document page as the centre of attention.

## Proposify screenshot (sent by Mo, 30 Dec)

What we take from it, as inspiration and not a copy:
- Deep teal-navy brand surface, with white headings and a cyan highlight colour.
- A cyan pill button with dark text as the main call to action.
- A row of proposal covers gliding slowly across the screen.
  - We use it on the login panel and in a "Recently sent" strip on the dashboard, with the covers drawn from our own proposals.
  - It pauses on hover and stays still for "reduce motion".

The colours below were updated to match: teal-navy and cyan replace the plain navy and blue, and coral stays for "needs your action".

## Direction (proposed name: "Koya Studio", replaces Ocean as D40)

**Colour: less grey, more brand.**
- **Page:** white, with soft blue tints (`#F4F7FF`) only where a surface needs separating. No more grey page background.
- **Brand navy `#13235B`:** used for big moments only: the dashboard header band, login panel, client page cover and sidebar brand area.
- **Primary blue:** stays `#2648E8` (buttons, links, active states).
- **One warm accent, coral `#FF7A59`:** "needs your action" moments, gap markers, the main call to action on the dashboard. Small doses only.
- **Status colours:** kept, but as soft filled pills with an icon, not grey outlines.
- **Contrast:** every pair still checked by the contrast test (WCAG AA).

**Shape and depth**
- Cards: 16 px radius, a soft blue-tinted shadow instead of grey borders, and they lift slightly on hover.
- Diagonal band, as in GitBook: the dashboard header ends at an angle, and the figure cards overlap it.
- Decorative outlined shapes (squares, circles, triangles, plus signs) in pale blue float slowly in brand areas only.
- "Paper stack" illustration: layered proposal pages drawn in SVG. Used on login, empty states and the client cover.

**Type**
- Headings stay Funnel Display but bigger and bolder at the top of each page, so it is clear where to look.
- Body stays Hanken Grotesk.

**Icons**
- `lucide-react` (free, open source, about 1 KB per icon) on nav items, buttons, status pills, activity rows and empty states.

**Motion** (all switched off for people who turn on "reduce motion")
- Shapes float.
- Cards rise and fade in one after another on page load.
- Buttons and rows react on hover.
- Toasts slide in.
- The journey rail fills in when the status changes.

## Screens

1. **Shell.**
   - A light left sidebar, as in the GitBook editor: the Koya mark at the top; New proposal as a coral button; nav with icons (Proposals, Needs my action, Health); the user with initials avatar and role at the bottom.
   - On phones it becomes a top bar with a menu.
2. **Dashboard.**
   - A navy diagonal header: "Good morning, Mo" and a line that changes by role, for example "2 proposals need your approval".
   - 4 figure cards overlapping the band: In progress, Waiting on approval, Sent this month, Viewed by clients.
   - Status tabs.
   - A table with client and company, owner avatar, status pill, gaps, last activity and a client-viewed dot.
   - A paper-stack illustration when it is empty.
3. **Proposal editor** (the GitBook editor look).
   - **Left:** a section tree with gap dots.
   - **Centre:** the proposal as a white page that looks like what the client will get, with the cover, then the sections.
     - Hovering a section shows a small toolbar (Edit, and Regenerate in Phase 3).
     - Editing happens in place on the page.
   - **Right panel:** journey steps, a "who needs to act" card with avatars, Notes from Claude, the approval comment thread and the activity timeline with icons.
   - **The main action** sits in a fixed bar at the top of the page and always says who you are and what you can do. For example, "You are reviewing as Demo Approver", with Approve and Request changes. This fixes today's confusion about which user is signed in.
4. **Approver review.**
   - A review banner: who submitted, when, and what changed since the last review.
   - The request-changes box opens inline under the banner, not in a popup.
5. **Login.** Split screen: the navy diagonal panel with floating shapes and the paper stack on one side, the form on clean white on the other.
6. **New proposal.** 3 steps (Client, Project, Commercials) with a progress bar and a live summary card of what Claude will receive.
7. **Client page.** The cover gets the navy band and the paper-stack illustration. The rest stays as it is, since it already reads well.

## How we avoid a guessing loop

1. **Step 0: mockup first.** A clickable mockup (one HTML page) of the dashboard and editor, in the new style, for Mo to react to in a browser. It costs no app code and gives one round of "more of this, less of that".
2. Then build the real thing in three commits:
   - tokens, icons, shell and dashboard;
   - editor and approver review;
   - login, new proposal, client cover and `/ui-kit`.
3. Gates on every commit: lint, typecheck, tests (contrast included), build, secrets check, no em dashes.
4. Mo takes the signed-in screenshots, since I cannot sign in as a demo user.

## What changes in the docs

- `docs/08-ui-ux.md`: Mo's document. I propose the changes as a new section, and Mo accepts them.
- `docs/decisions.md`: D40 (Koya Studio replaces Ocean), and D41 (`lucide-react`).
- No database change. No new paid service.

## What I need from Mo

1. Approve this direction (or change it).
2. 2 or 3 Proposify screenshots of the screens Mo likes.
3. OK to install `lucide-react`.
