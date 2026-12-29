# 03. Architecture

## Stack and why

| Layer | Choice | Why |
|---|---|---|
| App | Next.js App Router + TypeScript + Tailwind | One codebase for UI and server routes; free on Vercel |
| Hosting | Vercel (free) | Shareable link, env vars kept server-side |
| Database, auth, files | Supabase project `koya-week2` (free) | Postgres + Auth + Storage, RLS for permissions |
| AI | Claude API, `@anthropic-ai/sdk`, server-side only | Required by the brief |
| Email | Nodemailer + Gmail SMTP (koyaops@gmail.com, app password) | Free, about 500 emails/day, already tested |
| PDF | `@react-pdf/renderer` on the server | No headless browser needed on Vercel |
| Validation | `zod` | Same schema on client and server |
| Tests | Vitest for unit tests | Fast, simple |

Model: set by env `ANTHROPIC_MODEL` (default a current Sonnet model; check https://docs.claude.com for the current model ID and per-token prices before setting `lib/ai/pricing.ts`). Never hard-code prices from memory.

## Environment variables (names only)

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SECRET_KEY=            # server only
ANTHROPIC_API_KEY=              # server only
ANTHROPIC_MODEL=
GMAIL_USER=
GMAIL_APP_PASSWORD=             # server only
APP_BASE_URL=                   # e.g. http://localhost:3000 or the Vercel URL
CRON_SECRET=                    # server only; Phase 4 cron watchdog (D23)
```

## Status machine

```
draft ──generate──▶ generating ──ok──▶ in_review
                        │ fail
                        ▼
                  generation_failed ──retry──▶ generating

in_review ──submit──▶ pending_approval ──approve──▶ approved ──send──▶ sending ──ok──▶ sent
    ▲                       │ request changes            │ edit                │ fail
    └───────────────────────┘◀───────────────────────────┘                    ▼
                                                                          send_failed ──retry──▶ sending
```

Rules:
- `submit` is refused while any `[Needs input: ...]` marker or unresolved fact-check flag remains.
- `approve` stores `approved_by`, `approved_at`, `approved_fingerprint` (SHA-256 of all current section contents). Approver must not be the creator.
- Any section edit while `approved` or `pending_approval` moves status back to `in_review` and clears approval, with an event.
- Who can send: once approved, the salesperson who owns the proposal or any approver. The server check is the same for both.
- Before claiming, `send` checks `deliveries` for a `sent` row for this proposal + fingerprint and refuses if one exists. If the latest delivery is `uncertain`, Retry requires the user to tick "I checked the koyaops Sent folder and it was not sent"; that confirmation is logged as an event.
- `send` claims with `UPDATE proposals SET status='sending' WHERE id=$1 AND status IN ('approved','send_failed') AND approved_fingerprint = <current fingerprint> RETURNING *`.
- A section regeneration claims the section with a conditional update on `proposal_sections.locked_at` (`... WHERE id=$1 AND locked_at IS NULL RETURNING *`), not the whole proposal, and is refused unless the proposal is in an editable status (not `sending`, `sent` or `pending_approval`).
- Stuck check: a proposal in `generating` or `sending` for more than 10 minutes moves to `generation_failed` or `send_failed` with "Timed out, please retry", logged. A stuck send marks its open delivery `uncertain`. Runs on proposal page load, dashboard load and a daily Vercel cron (check current Vercel Hobby cron limits before writing `vercel.json`).
- `sent` is final. Changes after sending mean "Duplicate as new version" (stretch goal, Phase 4 only if time allows).

## Data model (Supabase, schema `public`)

Migration: `supabase/migrations/20261228120000_phase1_foundation.sql` (hand steps in `docs/setup/supabase-setup.md`).

Access model (D17, D18):
- All tables: RLS on. Every default privilege is revoked, then granted explicitly.
- `authenticated` (signed-in users): SELECT only, one read policy per table (`using (true)`: the whole team sees everything), except `test_mode_flags`, readable only when `private.is_admin()`. No insert, update or delete grants or policies: the browser can never write.
- `service_role` (the server's secret key): SELECT, INSERT, UPDATE, DELETE. Used only by server code after checking the user and role.
- `anon` (signed-out visitors): nothing. The client token page is served by server code.
- Schema `private` (not exposed to the Data API) holds `private.is_admin()`, `private.user_role()` (D19) and the trigger functions. `authenticated` has USAGE on it and EXECUTE on the two helpers only (D24).
- Database-level safety rules: no self-approval (`approved_by <> created_by`, A2); `approved`, `sending`, `send_failed` and `sent` require a full approval record; `sent` requires a share token and sent time; one `sent` delivery per approved version; one armed TEST MODE flag per kind.
- Triggers: a profile is created for every new Auth user (`koya_on_auth_user_created`, default salesperson); `updated_at` and `status_changed_at` are kept by triggers.

- **profiles**: `id` (= auth.users.id), `full_name`, `role` (`salesperson` | `approver`), `is_admin` (bool, default false; true only for the approver demo account), `created_at`
- **proposals**: `id`, `created_by`, `client_name`, `client_email`, `company_name`, `date_of_call`, `salesperson_name`, `intake` (jsonb, all 11 fields as entered), `status`, `status_changed_at` (for the stuck check), `approved_by`, `approved_at`, `approved_fingerprint`, `share_token` (random 32 bytes, base64url, unique, null until sent), `share_revoked` (bool), `pdf_path`, `sent_at`, `expires_at` (null until the proposal is sent; the send step sets it to 30 days after sending, A25), `first_viewed_at` and `view_count` (client views, A23; `view_count` is only ever increased in the database with `view_count = view_count + 1` through `record_client_view()`, never read-then-write), `last_error`, `created_at`, `updated_at`. Added by the second migration (D25, D26)
- **proposal_sections**: `id`, `proposal_id`, `key` (`introduction`, `project_scope`, `recommended_approach`, `deliverables`, `timeline`, `pricing`, `next_steps`), `position`, `content` (markdown), `current_version`, `locked_at`, `updated_at`; unique (`proposal_id`, `key`)
- **section_versions**: `id`, `section_id`, `version`, `content`, `source` (`ai_generate` | `ai_regenerate` | `human_edit` | `restore`), `instruction`, `created_by`, `created_at`
- **supporting_materials**: `id`, `proposal_id`, `kind` (`text` | `file`), `filename`, `storage_path`, `extracted_text` (capped), `created_by`, `created_at`
- **proposal_events** (the central log): `id`, `proposal_id`, `actor_id`, `type` (e.g. `created`, `generation_started`, `generation_succeeded`, `generation_failed`, `section_edited`, `section_regenerated`, `submitted`, `changes_requested`, `approved`, `approval_cleared`, `pdf_created`, `pdf_failed`, `email_sent`, `email_failed`, `email_uncertain`, `resend_confirmed_not_sent`, `link_revoked`, `stuck_timeout`, `test_mode_armed`, `test_mode_used`), `status` (`success` | `error` | `info`), `message`, `detail` (jsonb, no secrets), `created_at`
- **ai_calls**: `id`, `proposal_id`, `section_key` (null for full generation), `model`, `input_tokens`, `output_tokens`, `cost_usd`, `duration_ms`, `attempts`, `status`, `error_code`, `output` (raw model output, for "Recover draft", A19), `created_by`, `created_at`
- **approval_comments**: `id`, `proposal_id`, `author_id`, `body`, `created_at`
- **fact_check_flags**: `id`, `proposal_id`, `section_id`, `flagged_value`, `reason`, `status` (`open` | `dismissed`), `dismissed_by`, `dismiss_reason`, `dismissed_at`, `created_at`, `updated_at`
- **deliveries**: `id`, `proposal_id`, `approved_fingerprint`, `status` (`sending` | `sent` | `failed` | `uncertain`), `smtp_message_id`, `error_code`, `attempt`, `initiated_by` (who clicked Send), `created_at`, `updated_at`; partial unique index on (`proposal_id`, `approved_fingerprint`) where `status = 'sent'`, so only one sent email can exist per approved version
- **watchdog_heartbeats**: `id`, `ran_at`, `source` (`cron` | `manual`), `stuck_found`, `stuck_fixed`, `ok`, `error`, `duration_ms`. Written only by the cron (or a manual "Run now" on the health page), so a missing recent row means the cron did not run (A20)
- **test_mode_flags**: `id`, `failure_kind` (`ai_generate` | `ai_regenerate` | `smtp` | `pdf` | `db_save`), `armed_by`, `armed_at`, `expires_at` (15 minutes after arming), `consumed_at`, `consumed_by_proposal_id`, `cancelled_at`; one armed flag per kind; used once via a conditional update (A22)

Logging failure rule: if writing an event fails, the action still returns a visible error that includes "logging failed", writes to the server console (visible in Vercel logs) and stores `last_error` on the proposal where possible.

## AI design

- **Full generation**: one call. System prompt sets the role (Koya Talent proposal writer), tone, the template, and the rules: use only facts in `<intake>` and `<supporting_material>`; for anything missing write `[Needs input: <what>]`; never invent prices, dates, names, guarantees. Output is strict JSON `{ "sections": { "<key>": "<markdown>" }, "gaps": ["..."], "used_supporting_material": ["short notes"] }`, validated with zod; one repair retry if JSON is invalid (the only allowed extra Claude call).
- **Names are inserted by code**: client name, company name, salesperson name and date of call go into the title, header, greeting and signature from the intake. The model writes section bodies only. Where a body needs a name, the model writes a placeholder such as `{{company_name}}` and code fills it in.
- **Section regeneration**: one call with the intake, supporting material summary, the other sections (read-only context), the current section, and the salesperson's instruction. Returns only that section.
- **Fact check (code, not AI)**: extract money amounts, percentages and dates from each section, compare against intake + supporting text, flag anything not found. Flags are stored in `fact_check_flags`, show in the editor and block submit until dismissed by a human with a reason (logged).
- **Injection guard**: supporting text capped (e.g. 20,000 characters), wrapped in tags, model told it is untrusted reference data.
- **Retries**: 429 / 5xx / timeout only, exponential backoff with jitter, max 2 retries, each attempt counted in `ai_calls.attempts`.

## Routes (App Router)

Route protection lives in `proxy.ts` (Next.js 16 renamed `middleware` to `proxy`; follow the installed docs in `node_modules/next/dist/docs/`).

Pages:
- `/login`
- `/proposals` dashboard list, filters by status, usage panel
- `/proposals/new` intake form + supporting material
- `/proposals/[id]` editor: sections, versions, fact-check, gaps, timeline, actions by role
- `/proposals/[id]/preview` the final document view
- `/p/[token]` public client view (read-only, sent proposals only) with Download PDF. It and the PDF show the template's 6 numbered sections; "2. Proposed Solution" holds the stored `project_scope` and `recommended_approach` sections as sub-headings (see `08-ui-ux.md`, Document structure)
- `/admin/health` health check and TEST MODE toggles (admin only: approver with `is_admin`)

Server actions or route handlers (all authenticated except the token page):
- create proposal, generate, regenerate section, edit section, restore version, submit for approval, approve, request changes, send, retry send, revoke link, download PDF

## Email

Subject and body from `brief/assets/client-email-template.md`, `{{proposal_link}}` = `${APP_BASE_URL}/p/${share_token}`. PDF attached. Retries on transient SMTP errors. Each attempt writes a `deliveries` row; result (message id or error code) logged. An SMTP error before sending started (e.g. auth refused) marks the delivery `failed`. A timeout or connection drop after sending started marks it `uncertain`, because the email may already have gone.
