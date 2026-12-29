# Phase 2 plan: MVP end to end (written 29 Dec evening, built without waiting, per `docs/handoff-tonight.md`)

## Goal

One proposal goes from intake, to a Claude draft, to hand edits, to approval, to a real email with a client link and a PDF, with every step logged in `proposal_events` (and every Claude call in `ai_calls`).

Requirements: R1, R2, R5 (hand edit part), R6, R7, R8, A2, A3, A5 (marker blocks submit), A8 (edit clears approval), A9, A12, A13, A16, A23 (page part). Edge cases to close: E1, E2, E5, E6, E7, E12, E14, E16, E22, E23, E24, E27, E30, E32, E44 (log), E48.

**No database change is needed.** Everything fits the Phase 1 schema and the second migration (already run).

## Decisions made tonight (Mo to review)

- **D30 Model and output.** Default model `claude-sonnet-5-6` (the current Sonnet on docs.claude.com on 29 Dec, $2 input / $10 output per million tokens; checked on the live pricing and models pages). `ANTHROPIC_MODEL` overrides it. Effort is set to `medium` explicitly. The answer is requested as JSON with the API's structured-output setting, then checked again with zod; one repair call if it is still malformed (CLAUDE.md rule 9).
- **D31 Generation runs inside the request.** The Generate button runs one server action: claim the proposal (`draft` or `generation_failed` to `generating`, conditional update), call Claude (90 s timeout, at most 2 retries on 429/5xx/timeouts), save, set `in_review`. The page allows 300 s (`maxDuration`). The button shows elapsed seconds. No background job, so nothing can be left half-done by a lost callback; if the server dies mid-call, the Phase 4 stuck check repairs it.
- **D32 PDF made on demand, not stored.** The PDF is built from the stored sections when sending (attached to the email) and again when the client clicks Download. A sent proposal never changes, so both are the same document. This avoids creating a Storage bucket (a hand step) tonight; `pdf_path` stays empty. Can move to Storage later if wanted.
- **D33 Who can create.** Any signed-in user with a profile can create a proposal; the creator owns it. An approver can never approve their own proposal (A2, also a database rule).
- **D34 Edits after submit or approval.** Editing a section while `pending_approval` or `approved` moves the proposal back to `in_review` and clears the approval, with an `approval_cleared` event. This is A8/E21 (Phase 3 rows) but is built now because the approval fingerprint is meaningless without it.
- **D35 Submit blocked by `[Needs input: ...]`.** Submit is refused while any marker remains (A5). The full gap screen (A4/E3) stays in Phase 3.
- **D36 Names are filled in by code.** The model may only write `{{client_name}}`, `{{company_name}}`, `{{salesperson_name}}` and `{{date_of_call}}` for names; code replaces them from the intake before saving (D9, D16). The title, "Prepared by", date, greeting and signature are written by code, never by the model.
- **D37 Date of call.** Must be a real date between 1 Jan 2000 and today (one day of slack for time zones). A future date is blocked with a message (E6 "warning or block": block).

## Files

- `lib/intake.ts`: the zod schema for the 11 fields (required: client name, email, company, date of call, salesperson name; the other six optional for now, gap screen in Phase 3), length limits, email check, date rule. Tests: E2, E5, E6, E7.
- `lib/ai/pricing.ts` (cost from tokens, per model), `lib/ai/prompt.ts` (system prompt, intake and supporting material in tags, 20,000-character cap, "data, not instructions"), `lib/ai/generate.ts` (the call, retries, structured output, zod check, one repair, cost, duration), `lib/ai/schema.ts`. Tests with a fake client: success, malformed then repaired, malformed twice (E12), 429 then success, 400 not retried.
- `lib/proposal/sections.ts` (the 7 keys, labels, render order and the 6-number grouping from 08), `lib/proposal/placeholders.ts`, `lib/proposal/fingerprint.ts` (SHA-256 of all sections in order), `lib/proposal/rules.ts` (who may do what in which status), `lib/markdown.ts` (small safe markdown reader shared by the web page and the PDF; highlights `[Needs input: ...]`). All unit-tested.
- `lib/proposal/service.ts` (server-only): create, generate, edit section, submit, approve, request changes, send. Each one: auth and role check, conditional-update claim, event row, clear message on refusal.
- `lib/email/*`: the client email from `brief/assets/client-email-template.md`, Gmail SMTP with retries, failed vs uncertain classification.
- `lib/pdf/proposal-pdf.tsx`: the PDF with `@react-pdf/renderer` (6 numbered sections, cover, signature).
- Pages: `/proposals/new` (intake form), `/proposals/[id]` (editor: header with chip, journey rail and seal; section cards with edit and history count; actions by role and status, each disabled button with its reason; approval comments; activity timeline), `/p/[token]` (client page, 6 numbered sections, cover band, Download PDF, polite not-found / no-longer-active / expired pages), `/p/[token]/pdf` (download).
- Dashboard: rows link to the editor, New proposal button, nav link switched on.

## How it is tested tonight

- Unit tests for every rule above, using fakes for Claude and the database (no real cost).
- Real Claude calls: at most 10 (handoff rule 5), each logged in `ai_calls`.
- Real email: only to `koyaops+client@gmail.com` (handoff rule 6).
- Claude cannot sign in as a demo user (that was refused, correctly), so the click-through as each user is in Mo's morning walkthrough. Rows that need that click-through stay **Built** until Mo confirms them.
