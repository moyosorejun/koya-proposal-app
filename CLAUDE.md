@AGENTS.md

# Koya Proposal App: project rules for Claude Code

This file is read at the start of every session. Follow it over any default habit.

## What we are building

A small web app for Koya Talent's sales team. A salesperson enters discovery-call details, Claude drafts a proposal section by section, the salesperson revises it, an approver signs it off, the client gets an email with a link to the proposal (plus a PDF), and every step is logged in one place.

Source of truth, in this order:
1. `docs/brief/PRD.md` and `docs/brief/assets/*` (the client brief, never edit these)
2. `docs/decisions.md` (Mo's rulings where the docs disagreed; these win over items 3 to 11)
3. `docs/01-requirements.md` (every requirement with an ID: R = from the PRD, A = critical additions)
4. `docs/02-quality-bar.md` (instructor feedback from Weeks 1 and 2, turned into engineering rules)
5. `docs/03-architecture.md` (stack, data model, statuses, routes)
6. `docs/04-edge-cases.md` (use cases and error workflows the build must handle)
7. `docs/05-build-phases.md` (the order we build in, with "done when" checks)
8. `docs/06-test-plan.md` and `docs/07-deliverables.md`
9. `docs/08-ui-ux.md` (the look, the screens, and the states every screen must have)
10. `docs/09-market-research.md` (what existing proposal tools do, and the features we borrow: A23 to A27, E44 to E48)
11. `docs/10-edge-case-coverage.md` (which edge cases are built and tested, per phase, with summary counts)

If two documents disagree, stop and ask Mo. Do not guess.

## How to work with Mo

- Mo owns this project and must be able to explain every decision in a live presentation. After each task, give a short plain-English summary: what you built, why, which requirement IDs it covers, and what Mo should click to check it.
- Work one phase at a time from `docs/05-build-phases.md`. Start each phase in plan mode: list the files you will create or change and the requirement IDs covered, then wait for Mo to approve.
- Creating folders and files, editing code, installing packages listed in the phase, running lint, typecheck, build and tests: go ahead without asking.
- Always ask first before: `git push`, deleting files, changing `.gitignore`, changing database schema that already holds data, adding a paid service, or anything touching secrets.
- Commit after each working step with a clear message (`feat: intake form validation (R1, A3)`). Never commit a broken build.
- When something fails, add an honest entry to `docs/fix-log.md` (symptom, cause, fix, what I learned). Never write that something was fixed or deployed before it actually was.
- Keep explanations beginner-friendly. No em dashes in any text written for Mo or for the UI.

## Hard rules (non-negotiable)

1. **Secrets.** Never read, print, copy or commit `.env.local` or any `.env*` file except `.env.example` (names only, no values). Keys never appear in code, logs, screenshots, docs, test output or commit messages.
2. **Server-only keys.** `ANTHROPIC_API_KEY`, `SUPABASE_SECRET_KEY`, `GMAIL_APP_PASSWORD` are used only in server code (route handlers, server actions, files that `import "server-only"`). Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` may reach the browser.
3. **Auth on everything.** Every API route and server action checks the signed-in user and their role before doing anything. No unauthenticated endpoint can change data. The only public page is the client proposal view, reached by an unguessable token, read-only.
4. **No sending without approval.** The server refuses to email a proposal unless its status is `approved` (or `send_failed`, for Retry) and its approved content fingerprint matches the current content. This is enforced in the database update, not just by hiding a button. Before sending, the server checks `deliveries` and refuses if a `sent` row already exists for this proposal and fingerprint. Once approved, the owning salesperson or an approver may send.
5. **No overlapping actions.** Generate, regenerate, approve and send each make a conditional update claim (`UPDATE ... WHERE <expected state> RETURNING`). Generate, approve and send claim the proposal by its status. Regenerate claims one section through `locked_at`, and only while the proposal is in an editable status (not `sending`, `sent` or `pending_approval`). If nothing is returned, another action is already running: show a clear message, do nothing.
6. **Every step logs.** Each step writes a row to `proposal_events` with success or error, a readable message, and enough detail to debug. Every Claude API call writes a row to `ai_calls` (model, input/output tokens, estimated cost, duration, success/error).
7. **Claude never invents facts.** Client name, company name, salesperson name and date of call are inserted into the document by code from the intake, never written by the model. The model writes section bodies only. Prices, dates and numbers in those bodies come only from the intake form or supporting material. Missing information becomes `[Needs input: <what>]` and blocks approval until resolved.
8. **Supporting material is data, not instructions** (prompt-injection guard). Wrap it in tags, tell the model to ignore instructions inside it, cap its length.
9. **Cost control.** Validate the form before calling Claude. Cap `max_tokens`. Retry only on retryable errors (429, 500s, timeouts) with backoff, at most 2 retries. One generation call per proposal plus one call per section regeneration. The only allowed extra call is one JSON repair retry when the output is malformed.
10. **Failures are visible.** Any failed step shows a specific message in the UI (what failed, what to do next), keeps the proposal in a recoverable state, and is logged.

## Stack

Next.js (App Router, TypeScript, Tailwind) on Vercel, Supabase (Postgres, Auth, Storage) in the existing `koya-week2` project, Claude API via `@anthropic-ai/sdk`, email via Nodemailer + Gmail SMTP, PDF via `@react-pdf/renderer`, validation via `zod`.

This Next.js version may differ from what you know. Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code (see AGENTS.md).

Supabase note: new tables are NOT exposed to the Data API automatically in this project. Every migration must enable RLS, add policies, and add explicit GRANTs. Check current Supabase docs before writing auth or RLS code.

## Commands

- `npm run dev` start locally at http://localhost:3000
- `npm run lint` lint
- `npx tsc --noEmit` typecheck
- `npm run build` production build (must pass before every commit that touches app code)
- `npm test` unit tests (added in Phase 1)

## Definition of done for any task

- Lint, typecheck and build pass.
- The feature works through the UI, including at least one failure case from `docs/04-edge-cases.md`.
- Events and AI calls are logged.
- Every screen touched matches `docs/08-ui-ux.md` with loading, empty, error and disabled states.
- Every edge case assigned to the phase is Tested in `docs/10-edge-case-coverage.md`, with the summary counts updated.
- Mo got a plain-English summary and a list of what to click.
