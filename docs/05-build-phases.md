# 05. Build phases

**Strategy:** get a thin version working end to end first (MVP), deploy it, then harden.

Each phase starts in plan mode and ends with:

- a commit
- a deploy check
- a plain-English summary for Mo

Each phase has a one-line prompt Mo types into Claude Code. The details live in these docs, so the prompt stays short.

&nbsp;

---

## Phase 0. Setup (Mo, mostly done)

- [x] Repo `moyosorejun/koya-proposal-app`, Next.js starter, `.env.local` ignored

- [x] Claude Code signed in to the Koya org

- [x] Gmail SMTP test prints `SENT` (28 Dec)

- [x] Vercel project connected, starter page live: https://koya-proposal-app-ebon.vercel.app/ (28 Dec)

- [ ] **Still to do: env vars in Vercel** (see below)

&nbsp;

### Env vars in Vercel

Deferred on purpose, because the starter page needs none. Must be done **before the Phase 1 deploy check**.

Where: Vercel > your project > **Settings** > **Environment Variables**.

Add them in **two batches**, because the Type you pick applies to the whole form.

**Batch 1. Type: Secret**

- `SUPABASE_SECRET_KEY`
- `ANTHROPIC_API_KEY`
- `GMAIL_APP_PASSWORD`
- `CRON_SECRET` (see "How to make CRON_SECRET" below, D23)

**Batch 2. Type: Config**

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `GMAIL_USER`
- `APP_BASE_URL` = `https://koya-proposal-app-ebon.vercel.app`

**Later (Phase 2):** `ANTHROPIC_MODEL`. Then redeploy.

> Claude Code: remind Mo of this at the end of Phase 1, and never ask for or read the values.

&nbsp;

### How to make CRON_SECRET

`CRON_SECRET` is **not** something you look up anywhere. You make it yourself. It is just a long random password that only Vercel's daily cron job and our app know. The app uses it to check that the "find stuck proposals" call really comes from Vercel (D23). It is not used until Phase 4, but adding it now means you only set env vars up once.

1. Open a terminal (PowerShell or the VS Code terminal) and run:

   ```
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```

2. It prints one line of random letters and numbers. That line is your `CRON_SECRET`.

3. Open `.env.local` yourself and add the line `CRON_SECRET=` followed by that value.

4. In Vercel, add `CRON_SECRET` with the **same value**, type **Secret**.

5. Close the terminal. Do not paste the value into chat, docs or screenshots.

When Vercel runs the cron job, it automatically sends this value in the `Authorization` header, and the route refuses any call without it (401).

&nbsp;

---

## Phase 1. Foundation (Mon evening / Tue morning)

**Prompt:** `Start Phase 1 from docs/05-build-phases.md. Plan first.`

### What gets built

- **Install:** `@supabase/supabase-js`, `@supabase/ssr`, `@anthropic-ai/sdk`, `zod`, `nodemailer`, `@types/nodemailer`, `server-only`, `vitest`

- **`lib/supabase/`:** browser client, server client (cookies), admin client (secret key, `server-only`)

- **`lib/env.ts`:** validates env vars at startup with zod (names only in errors)

- **SQL migration** in `supabase/migrations/`:
  - all tables in `03-architecture.md` (including `fact_check_flags`, `deliveries` and `profiles.is_admin`)
  - RLS, policies, GRANTs
  - Mo runs it in the Supabase SQL editor (Claude Code gives the file, Mo pastes and runs), following `docs/setup/supabase-setup.md`

- **Auth:**
  - `/login` page
  - `proxy.ts` (Next.js 16's name for middleware; follow the installed docs) protecting everything except `/login` and `/p/*`
  - role helper `requireRole()` plus an admin check on `is_admin`

- **Demo users:** seed instructions for 2 demo users (salesperson, approver), created by Mo in the Supabase dashboard, roles set in `profiles`. The approver also gets `is_admin = true`. No third account.

- **Helpers:** `lib/events.ts` `logEvent()` and `lib/retry.ts`

- **Setup:** `.env.example`, Vitest set up, first tests for `retry` and env validation

### Done when

- Mo can log in locally as both demo users
- Mo sees an empty `/proposals` page
- build passes
- Vercel env vars added (see Phase 0)
- deployed to Vercel, and login works in a private window
- edge cases Tested in `10-edge-case-coverage.md`: **E26, E34 (helper), E37**

&nbsp;

---

## Phase 1b. UI foundation (Tue)

**Prompt:** `Start Phase 1b from docs/05-build-phases.md. Plan first.`

Builds the look from `08-ui-ux.md` once, so every later phase uses it instead of restyling on Thursday.

### What gets built

- **Tokens and fonts:** the colours, radius and spacing from 08 as Tailwind v4 `@theme` tokens in `app/globals.css`; Bricolage Grotesque (headings, big numbers) and Geist (everything else) via `next/font/google`

- **App shell:** top bar with "Koya Proposals", nav (Proposals, New proposal, Health for admins), user name + role chip, Sign out; space for the TEST MODE banner

- **Components:**
  - `Button` (primary, secondary, danger; disabled state shows its reason)
  - `StatusChip` (one look for every status, as in 08)
  - `Card`
  - `Field` (label, input, field-level error, character count)
  - `Dialog`
  - `Toast` (success messages using the button's verb)
  - `EmptyState` (what goes here + the next action)

- **Restyle:** the login page and the empty `/proposals` dashboard

### Done when

- the login page and empty dashboard match 08, with loading, empty, error and disabled states
- keyboard focus visible, labels on every input, works at 375px and 1280px
- screenshots of both screens at 1280px and 375px, compared against 08
- edge cases: none assigned (UI only)

&nbsp;

---

## Phase 2. MVP end to end (Tue)

**Prompt:** `Start Phase 2. Plan first.`

### What gets built

- `/proposals/new` intake form (R1, A3) with zod validation (switch on the "New proposal" nav link in `components/shell/nav-items.ts`, D27)

- **Generate (R2):** Claude call, JSON output, sections saved, `ai_calls` logged, status machine with locks (A9)

- `/proposals/[id]` **editor:** view and hand-edit sections (versions saved)

- **Approval:** submit for approval, approve (A2), request changes (A16)

- **Send** (owning salesperson or approver, once approved): PDF, email via Gmail, `deliveries` row, share token page `/p/[token]` (R7, A12)

- **Dashboard** list with status (R8)

- **Client view logging (A23, page part):** first client view logs `client_viewed` and sets `first_viewed_at`; later views add to `view_count`; signed-in team views ignored. Needs the second small migration (D25)

### Done when

- one complete proposal goes from intake to a real email in Mo's inbox
- the client link opens in a private window
- every step appears in the timeline
- deployed
- edge cases Tested in `10-edge-case-coverage.md`: **E1, E2, E5, E6, E7, E12, E14, E16, E22, E23, E24, E27, E30, E32, E44 (log), E48**

&nbsp;

---

## Phase 3. Intelligence and safety (Wed)

**Prompt:** `Start Phase 3. Plan first.`

### What gets built

- Pre-generation missing-info check (A4), `[Needs input]` handling and submit block (R3, A5)

- **Supporting material:** paste + upload .txt/.md/.pdf, text extraction, injection guard (R4, A13)

- **Section regeneration** with instruction (R5), version history and restore (A7)

- Deterministic **fact check** panel (A6)

- **Approval cleared on edit** (A8), fingerprint check on send

- **Link expiry (A25):** client links expire 30 days after sending; the expired page shows no content and names the salesperson to contact; logged. Uses `expires_at` from the second migration (D25)

### Done when

Edge cases Tested in `10-edge-case-coverage.md`: **E3, E4, E8, E9, E10, E15, E17, E18, E19, E20, E21, E25, E31, E33, E43, E45**

&nbsp;

---

## Phase 4. Failure handling and polish (Thu)

**Prompt:** `Start Phase 4. Plan first.`

**Split (Mo, 31 Dec):** Phase 4a is safety first: every source the app depends on gets a designed and tested failure path (the source failure matrix in `02-quality-bar.md`, D56), with TEST MODE, the Health page, the stuck check and the daily job. Phase 4b follows: usage panel (A11), internal notifications (A24, to koyaops+ addresses only), the Viewed chip (A23), the duplicate warning (A18) and the price-consistency check.

### What gets built

- **Retries:** retry paths and failed states for generation, PDF, email (A10), Retry buttons

- **Logging-failure path** (E34), **health page** (A15), **usage panel** (A11) (switch on the "Health" nav link in `components/shell/nav-items.ts`, D27)

- **Polish:** timeline UI (A14), clear error copy everywhere, loading states, mobile check

- **Duplicates and saves:** duplicate checks (A18), save-step retries and "Recover draft" (A19)

- **Stuck proposals (A20):**
  - stuck check on proposal and dashboard page load
  - plus a daily Vercel cron watchdog + heartbeat
  - check current Vercel Hobby cron limits before writing `vercel.json`

- **Cron security (D23):** the cron watchdog route checks `Authorization: Bearer <CRON_SECRET>` and returns 401 otherwise. No endpoint ships without auth.

- **Dashboard numbers (A21):** number cards, success metrics and a summary line built in code, no AI call

- **Uncertain deliveries (A18, E39):** "I checked the koyaops Sent folder and it was not sent" confirmation before Retry, logged

- **TEST MODE (A22, E42):** a safe way to simulate failures for the demo:
  - admin-only toggles in `/admin/health` (for example force SMTP failure, force AI failure)
  - never touch real keys
  - clearly labelled "TEST MODE" in the UI
  - affect only the next action
  - logged as events

- **Client view chip (A23, chip part):** "Viewed 2h ago" next to the Sent chip

- **Internal notifications (A24):** emails to the approver on submit, and to the owner on approved, changes requested and first client view. A failed notification is logged (`notification_failed`) and never blocks the main action

- **Unit tests** for status transitions, fact check, fingerprint, lock behaviour

- **Stretch, only if time allows:**
  - "Duplicate as new version" for sent proposals
  - client "Accept proposal" (A26)
  - reuse a past proposal as supporting material (A27)

### Done when

- every row in `04-edge-cases.md` has been tried and the result recorded in `06-test-plan.md`
- edge cases Tested in `10-edge-case-coverage.md`: **E11, E13, E18, E20, E28, E29, E34 (UI), E35, E36, E38, E39, E40, E41, E42, E44 (chip), E46** (E47 only if A26 is built). E18 and E20 moved here from Phase 3 (31 Dec)
- every row of the source failure matrix (`02-quality-bar.md`) forced live once with its TEST MODE switch, with the message, the state left and the Activity entry recorded

&nbsp;

---

## Phase 5. Evidence and deliverables (Thu evening / Fri)

**Prompt:** `Start Phase 5. Help me fill docs/06-test-plan.md and draft the deliverables in docs/07-deliverables.md.`

### What gets done

- Run the 7 PRD tests on the deployed app, capture screenshots into a shared Drive folder

- Generate the sample proposal PDF

- One-pager, reflection sheet, Loom cue cards

- Final link sweep in a private window

- **Carried over from the Phase 4a side-panel test (Mo, 31 Dec), must be closed before the Loom:**
  - Speed: Approve took over 7 s. Done on 31 Dec: proposal and sections are read in one round trip in seven actions, and every Activity entry now records `elapsed_ms`. Still to do: put the Vercel functions in the same region as the Supabase database (`regions` in `vercel.json`; the functions run in Washington, `iad1`), then time Approve, Submit and Send again from the `elapsed_ms` values and record the before and after here.
  - TEST MODE banner: done on 31 Dec, the red banner stays pinned while the page scrolls and the editor bar moves down under it. Re-check on a phone-width window with the side panel.

&nbsp;

---

## Daily plan

| Day | Plan |
|---|---|
| Mon 28 Dec | Finish Phase 0, context folder, Phase 1 start. Week 2 retro 6 PM |
| Tue 29 Dec | Phase 1 finish, Phase 1b, Phase 2 |
| Wed 30 Dec | Phase 3. Office hours 6:30 to 7:30 PM (bring questions) |
| Thu 31 Dec | Phase 4, test evidence. Office hours 6 to 7 PM |
| Fri 1 Jan | Phase 5: Loom, one-pager, reflection, submit by 11:59 PM, presentation |
