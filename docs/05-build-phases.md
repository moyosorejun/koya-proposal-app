# 05. Build phases

Strategy: get a thin version working end to end first (MVP), deploy it, then harden. Each phase starts in plan mode and ends with a commit, a deploy check and a plain-English summary for Mo.

Each phase has a one-line prompt Mo types into Claude Code. The details live in these docs, so the prompt stays short.

---

## Phase 0. Setup (Mo, mostly done)

- [x] Repo `moyosorejun/koya-proposal-app`, Next.js starter, `.env.local` ignored
- [x] Claude Code signed in to the Koya org
- [x] Gmail SMTP test prints `SENT` (28 Dec)
- [x] Vercel project connected, starter page live: https://koya-proposal-app-ebon.vercel.app/ (28 Dec)
- [ ] **Still to do: env vars in Vercel.** Deferred on purpose, the starter page needs none. Must be done before the Phase 1 deploy check. In Vercel > Settings > Environment Variables, add in two batches because the Type applies to the whole form:
  - Type **Secret**: `SUPABASE_SECRET_KEY`, `ANTHROPIC_API_KEY`, `GMAIL_APP_PASSWORD`, `CRON_SECRET` (a long random string Mo generates; same value in `.env.local`, D23)
  - Type **Config**: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `GMAIL_USER`, `APP_BASE_URL=https://koya-proposal-app-ebon.vercel.app`
  - Later (Phase 2): `ANTHROPIC_MODEL`. Then redeploy.
  - Claude Code: remind Mo of this at the end of Phase 1, and never ask for or read the values.

## Phase 1. Foundation (Mon evening / Tue morning)

Prompt: `Start Phase 1 from docs/05-build-phases.md. Plan first.`

- Install: `@supabase/supabase-js`, `@supabase/ssr`, `@anthropic-ai/sdk`, `zod`, `nodemailer`, `@types/nodemailer`, `server-only`, `vitest`
- `lib/supabase/` browser client, server client (cookies), admin client (secret key, `server-only`)
- `lib/env.ts` validates env vars at startup with zod (names only in errors)
- SQL migration in `supabase/migrations/` for all tables in `03-architecture.md` (including `fact_check_flags`, `deliveries` and `profiles.is_admin`), RLS, policies, GRANTs. Mo runs it in the Supabase SQL editor (Claude Code gives the file, Mo pastes and runs), following `docs/setup/supabase-setup.md`
- Auth: `/login` page, `proxy.ts` (Next.js 16's name for middleware; follow the installed docs) protecting everything except `/login` and `/p/*`, role helper `requireRole()` plus an admin check on `is_admin`
- Seed instructions for 2 demo users (salesperson, approver) created by Mo in the Supabase dashboard, roles set in `profiles`; the approver also gets `is_admin = true`. No third account
- `lib/events.ts` `logEvent()` and `lib/retry.ts`
- `.env.example`, Vitest set up, first tests for `retry` and env validation

Done when: Mo can log in locally as both demo users, sees an empty `/proposals` page, build passes, Vercel env vars added (see Phase 0), deployed to Vercel and login works in a private window.

## Phase 2. MVP end to end (Tue)

Prompt: `Start Phase 2. Plan first.`

- `/proposals/new` intake form (R1, A3) with zod validation
- Generate (R2): Claude call, JSON output, sections saved, `ai_calls` logged, status machine with locks (A9)
- `/proposals/[id]` editor: view and hand-edit sections (versions saved)
- Submit for approval, approve (A2), request changes (A16)
- Send (owning salesperson or approver, once approved): PDF, email via Gmail, `deliveries` row, share token page `/p/[token]` (R7, A12)
- Dashboard list with status (R8)

Done when: one complete proposal goes from intake to a real email in Mo's inbox, the client link opens in a private window, every step appears in the timeline. Deployed.

## Phase 3. Intelligence and safety (Wed)

Prompt: `Start Phase 3. Plan first.`

- Pre-generation missing-info check (A4), `[Needs input]` handling and submit block (R3, A5)
- Supporting material: paste + upload .txt/.md/.pdf, text extraction, injection guard (R4, A13)
- Section regeneration with instruction (R5), version history and restore (A7)
- Deterministic fact check panel (A6)
- Approval cleared on edit (A8), fingerprint check on send

Done when: E3, E8, E9, E15, E16 to E21, E25, E31, E43 behave as in `04-edge-cases.md`.

## Phase 4. Failure handling and polish (Thu)

Prompt: `Start Phase 4. Plan first.`

- Retry paths and failed states for generation, PDF, email (A10), Retry buttons
- Logging-failure path (E34), health page (A15), usage panel (A11)
- Timeline UI (A14), clear error copy everywhere, loading states, mobile check
- Duplicate checks (A18), save-step retries and "Recover draft" (A19)
- Stuck check on proposal and dashboard page load, plus a daily Vercel cron watchdog + heartbeat (A20; check current Vercel Hobby cron limits before writing `vercel.json`); dashboard number cards, success metrics and a summary line built in code, no AI call (A21)
- The cron watchdog route checks `Authorization: Bearer <CRON_SECRET>` and returns 401 otherwise; no endpoint ships without auth (D23)
- Uncertain deliveries: "I checked the koyaops Sent folder and it was not sent" confirmation before Retry, logged (A18, E39)
- A safe way to simulate failures for the demo: admin-only TEST MODE toggles in `/admin/health` (e.g. force SMTP failure, force AI failure) that never touch real keys, are clearly labelled "TEST MODE" in the UI, affect only the next action, and are logged as events (A22, E42)
- Unit tests for status transitions, fact check, fingerprint, lock behaviour
- Stretch, only if time allows: "Duplicate as new version" for sent proposals

Done when: every row in `04-edge-cases.md` has been tried and the result recorded in `06-test-plan.md`.

## Phase 5. Evidence and deliverables (Thu evening / Fri)

Prompt: `Start Phase 5. Help me fill docs/06-test-plan.md and draft the deliverables in docs/07-deliverables.md.`

- Run the 7 PRD tests on the deployed app, capture screenshots into a shared Drive folder
- Generate the sample proposal PDF
- One-pager, reflection sheet, Loom cue cards
- Final link sweep in a private window

## Daily plan

| Day | Plan |
|---|---|
| Mon 28 Dec | Finish Phase 0, context folder, Phase 1 start. Week 2 retro 6 PM |
| Tue 29 Dec | Phase 1 finish, Phase 2 |
| Wed 30 Dec | Phase 3. Office hours 6:30 to 7:30 PM (bring questions) |
| Thu 31 Dec | Phase 4, test evidence. Office hours 6 to 7 PM |
| Fri 1 Jan | Phase 5: Loom, one-pager, reflection, submit by 11:59 PM, presentation |
