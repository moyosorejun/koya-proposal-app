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
- `send` claims with `UPDATE proposals SET status='sending' WHERE id=$1 AND status IN ('approved','send_failed') AND approved_fingerprint = <current fingerprint> RETURNING *`.
- A section regeneration claims the section (`sections.locked_at`), not the whole proposal, but is refused if status is `sending` or `sent`.
- `sent` is final. Changes after sending mean "Duplicate as new version".

## Data model (Supabase, schema `public`)

All tables: RLS on, explicit GRANTs to `authenticated`, no grants to `anon` except via server code using the secret key for the token page.

- **profiles**: `id` (= auth.users.id), `full_name`, `role` (`salesperson` | `approver` | `admin`), `created_at`
- **proposals**: `id`, `created_by`, `client_name`, `client_email`, `company_name`, `date_of_call`, `salesperson_name`, `intake` (jsonb, all 11 fields as entered), `status`, `approved_by`, `approved_at`, `approved_fingerprint`, `share_token` (random 32 bytes, base64url, unique, null until sent), `share_revoked` (bool), `pdf_path`, `sent_at`, `last_error`, `created_at`, `updated_at`
- **proposal_sections**: `id`, `proposal_id`, `key` (`introduction`, `project_scope`, `recommended_approach`, `deliverables`, `timeline`, `pricing`, `next_steps`), `position`, `content` (markdown), `current_version`, `locked_at`, `updated_at`; unique (`proposal_id`, `key`)
- **section_versions**: `id`, `section_id`, `version`, `content`, `source` (`ai_generate` | `ai_regenerate` | `human_edit` | `restore`), `instruction`, `created_by`, `created_at`
- **supporting_materials**: `id`, `proposal_id`, `kind` (`text` | `file`), `filename`, `storage_path`, `extracted_text` (capped), `created_by`, `created_at`
- **proposal_events** (the central log): `id`, `proposal_id`, `actor_id`, `type` (e.g. `created`, `generation_started`, `generation_succeeded`, `generation_failed`, `section_edited`, `section_regenerated`, `submitted`, `changes_requested`, `approved`, `approval_cleared`, `pdf_created`, `pdf_failed`, `email_sent`, `email_failed`, `link_revoked`), `status` (`success` | `error` | `info`), `message`, `detail` (jsonb, no secrets), `created_at`
- **ai_calls**: `id`, `proposal_id`, `section_key` (null for full generation), `model`, `input_tokens`, `output_tokens`, `cost_usd`, `duration_ms`, `attempts`, `status`, `error_code`, `created_at`
- **approval_comments**: `id`, `proposal_id`, `author_id`, `body`, `created_at`

Logging failure rule: if writing an event fails, the action still returns a visible error that includes "logging failed", writes to the server console (visible in Vercel logs) and stores `last_error` on the proposal where possible.

## AI design

- **Full generation**: one call. System prompt sets the role (Koya Talent proposal writer), tone, the template, and the rules: use only facts in `<intake>` and `<supporting_material>`; for anything missing write `[Needs input: <what>]`; never invent prices, dates, names, guarantees. Output is strict JSON `{ "sections": { "<key>": "<markdown>" }, "gaps": ["..."], "used_supporting_material": ["short notes"] }`, validated with zod; one repair retry if JSON is invalid.
- **Section regeneration**: one call with the intake, supporting material summary, the other sections (read-only context), the current section, and the salesperson's instruction. Returns only that section.
- **Fact check (code, not AI)**: extract money amounts, percentages and dates from each section, compare against intake + supporting text, flag anything not found. Flags show in the editor and block submit until dismissed by a human with a reason (logged).
- **Injection guard**: supporting text capped (e.g. 20,000 characters), wrapped in tags, model told it is untrusted reference data.
- **Retries**: 429 / 5xx / timeout only, exponential backoff with jitter, max 2 retries, each attempt counted in `ai_calls.attempts`.

## Routes (App Router)

Pages:
- `/login`
- `/proposals` dashboard list, filters by status, usage panel
- `/proposals/new` intake form + supporting material
- `/proposals/[id]` editor: sections, versions, fact-check, gaps, timeline, actions by role
- `/proposals/[id]/preview` the final document view
- `/p/[token]` public client view (read-only, sent proposals only) with Download PDF
- `/admin/health` health check (admin only)

Server actions or route handlers (all authenticated except the token page):
- create proposal, generate, regenerate section, edit section, restore version, submit for approval, approve, request changes, send, retry send, revoke link, download PDF

## Email

Subject and body from `brief/assets/client-email-template.md`, `{{proposal_link}}` = `${APP_BASE_URL}/p/${share_token}`. PDF attached. Retries on transient SMTP errors. Result (message id or error code) logged.
