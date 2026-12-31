# 02. Quality bar: instructor feedback turned into rules

Mo scored 9/15 in Week 1 and 12.5/15 in Week 2. The target is 15/15. Each point below was raised by an instructor. The right-hand column is how this web app answers it.

## Week 2 retro: patterns seen across the cohort (28 Dec)

| Retro point | Rule in this build | Where |
|---|---|---|
| Duplicates: add duplicate checks on the data | Before creating a proposal, check for an open proposal with the same client email + company in the last 14 days and warn ("Open existing or create anyway?"). Unique constraints on section keys and share tokens. Send is idempotent: one email per approved version, enforced by the `deliveries` table | A18, E38, E39 |
| Failure path: a failing step must not stop the run; retry the save step too | Database writes (saving sections, versions, status, events) go through the same retry helper as Claude and email. If Claude succeeds but the save fails, the AI output is not lost: it is kept in the `ai_calls` row and the save is retried | A10, A19, E40 |
| Always on: scheduled run, and a way to know a run did not happen | A Vercel cron job runs a watchdog every day (Hobby plan cron limits apply: check current Vercel docs). It finds proposals stuck in `generating` or `sending` longer than 10 minutes, moves them to the failed state with a logged reason, and records a heartbeat row. The health page shows the last heartbeat; a missing heartbeat means the job did not run. The same stuck check also runs on proposal and dashboard page loads, so the daily schedule is a backstop. The same ping keeps Supabase from pausing | A20, E41 |
| Dashboard design: key numbers first as cards, a short AI summary, detail one click away | `/proposals` opens with number cards (open drafts, awaiting approval, sent this week, average time intake to sent, AI cost this week), then a short summary line built from those numbers in code (no AI call), then the list; each card filters the list; each row opens the proposal | A14, A21 |
| Security: keys in credentials, webhooks need auth, passwords off screen | Keys only in env; every action authenticated; no passwords shown in the UI, Loom or screenshots (demo logins only in the one-pager) | A1, A17 |
| Before you submit: every link a reviewer needs; a link we cannot open cannot be marked | Final sweep in a private window | `07-deliverables.md` |
| One-pager and test tab: about one page, no placeholders like "[add link]" | Placeholder grep before submitting | `07-deliverables.md` |
| Success criteria: how long a report takes and how accurate the figures must be | One-pager states measurable targets (see `07-deliverables.md`), and the app measures them | A21 |
| Video: speak in your own words, show one failure live | Cue cards only; the Loom includes a live forced failure and its recovery | `07-deliverables.md` |

## Week 2 feedback (most recent, highest priority)

| Feedback | Rule in this build | Where |
|---|---|---|
| No error path after a source's retries ran out | Every external call (Claude, Supabase, SMTP, PDF) has retries, then a defined failed state, a logged event and a UI message with a Retry action. One failed step never leaves the proposal stuck in `generating` or `sending` | `lib/retry.ts`, status machine, A10 |
| Key typed into a node header instead of a credential | Keys live only in env vars. Server-only modules use `import "server-only"`. A pre-commit check (or CI step) greps for key patterns | A17, Hard rule 1-2 |
| No run lock between scheduled and manual runs | Conditional status updates claim the proposal before any action. Buttons disable while running, but the database is the real lock | A9, Hard rule 5 |
| Acknowledge webhook had no authentication | Every route handler and server action checks session and role. RLS on every table. The public token page is read-only | A1, Hard rule 3 |
| Loom sounded like a script | Cue cards with bullets only, in Mo's own words, practised twice. Varied pace. Show, don't narrate | `07-deliverables.md` |
| One-pager header still said "Loom: [add link]" | Final link sweep: grep every deliverable for `[`, `TODO`, `add link`, `http` and open every link in a private window | `07-deliverables.md` |
| Test table pointed to screenshots with no link | Evidence folder link (Google Drive, viewable by anyone with link) in every row, plus the proposal ID and event IDs | `06-test-plan.md` |
| Strengths to keep: clear UI, every flagged record listed with how it was counted, AI summary labelled as checked | Keep: fact-check panel listing each flagged number and why; "AI draft, reviewed by X on date" label; clear dashboard | A6, A14 |

### Week 2 checklist, built in as requirements (Mo, 31 Dec)

Every item is a requirement from day one, not a fix at the end. Where each one is enforced, and how it is proved:

| Requirement | Where it is enforced | Proof |
|---|---|---|
| Every step has its own error path | Generation, revision, fill, document upload, PDF, approval, email and logging each return a specific message and log a success, refused or error event. A failed step keeps the proposal recoverable (old text kept, lock released, status put back) | Service tests assert the refusal and the logged event per path (`lib/proposal/service.test.ts`). Phase 4 TEST MODE adds forced approval and logging failures (PRD test 7) |
| Keys only in environment variables | Keys live in `.env.local` (never committed) and Vercel. Server-only modules import `server-only`. No new keys in Phase 3 | `npm run check:secrets` before every commit |
| Every endpoint authenticated | Every server action checks the signed-in user first (`authorizeAction`), then the service re-checks role and status in `rules.ts`. Admin-only actions (standard terms) check admin twice. The client page is read-only by token | Service tests: wrong role, wrong owner and wrong status refused before any write or AI call |
| No overlapping actions | Generate, approve and send claim by status; a revision claims the section lock; edit, restore and gap answers claim the version (`current_version`); a change after approval clears it first, conditional on status | Service tests for double clicks, a submit during a revision, and an edit racing a send |
| Traceability | Every action writes an event with the person: created, generated, edited, revised (with the instruction), restored, gap answered, flag dismissed (with the reason), submitted, approved, sent, viewed, link revoked or extended. The editor shows the whole history, and each section's version history | Activity list and History dialog in the editor; screenshot of a sent proposal's history (Phase 5) |
| Submission checklist ticked before submitting | Final sweep in `07-deliverables.md`: every link opened in a private window, no placeholders, all evidence linked | Ticked on submission day |
| Loom from cue cards, not a script | Cue cards only, practise once, then record | `07-deliverables.md` |

### Source failure matrix (Phase 4a, 1 Jan)

Mo's brief for Phase 4: "If Claude is down, what do you do? If the intake form is down...", plus the instructor's points about error paths after retries and endpoints without authentication. Every source the app depends on has a designed failure: what the person sees, the state it leaves, what is logged, and how it is forced live. "Forced by" names the TEST MODE switch on the Health page.

| # | Source | Failure modes | What the person sees | State left | Logged | Forced by | Proof |
|---|---|---|---|---|---|---|---|
| 1 | Claude (Generate) | down, 429, 5xx, timeout, refused, bad key, malformed or cut-off answer, the 300 s function limit | A specific message and Retry. "Took too long" when the 240 s budget runs out | `generation_failed`, never stuck; every attempt's cost in `ai_calls` | `generation_failed`, `ai_calls` rows | `ai_generate`, `stuck` | `lib/ai/generate.test.ts`, `service.test.ts` "generation: Claude down..." |
| 2 | Claude (Revise, Fill) | as above | A message on that section or on the form; old text kept | Section lock released; lock lifetime (5 min) longer than the longest revise | `regeneration_failed`, `fill_failed`, `ai_calls` (fill repair now allowed by the fifth migration) | `ai_regenerate` (E18), `ai_fill` | `service.test.ts` revise tests |
| 3 | Database: claims and status writes | network drop, 5xx, timeout | "The database could not be reached. Nothing changed. Try again in a minute." Never "already being sent" | Unchanged. Each claim is retried first | `*_failed` with code `db_unreachable` | `db_save` | `service.test.ts` "a database outage is reported as an outage" |
| 4 | Database: save after Claude finished | save fails | "The draft was written but could not be saved... click Recover draft (no new Claude call, no cost)" (A19, E40) | `generation_failed`; Claude's answer kept in `ai_calls.output` | `generation_failed` code `save_failed`, then `draft_recovered` | `db_save` | `service.test.ts` "Recover draft" |
| 5 | Database: page reads | down or partly down | Proposal page names what could not load; a failed sections read has its own message; Send is off when the delivery record is unknown | Nothing changes | Server log | (Health shows Database down) | Editor page code; side-panel run |
| 6 | Supabase Auth | unreachable, slow, 5xx | "The sign-in service cannot be reached. Your work is safe; try again in a minute." on sign-in, in actions, and as a notice on the sign-in page | No false "signed out" or "not set up" | `sign_in_failed` reason `auth_unavailable` with the code | `auth` (the arming admin's own next sign-in) | `auth.test.ts`, `sign-in-failure.test.ts` |
| 7 | Approval | the approval write fails | "Approval was not saved, so nothing can be sent yet. The proposal is still waiting for approval." | `pending_approval`, no fingerprint stored | `approve_failed` | `approval` | `service.test.ts` "approval failure (PRD test 7)" |
| 8 | Gmail SMTP | refused, connection, timeout after hand-over, missing settings | Failed: "Nothing was sent. Retry is safe." Uncertain: "may have been sent: check the koyaops Sent folder" and a tick box before Retry. Missing settings are found before anything is claimed | `send_failed`; delivery `failed` or `uncertain`; never stuck in `sending` | `email_failed`, `email_uncertain`, `send_not_configured` | `smtp` (PRD test 7), `smtp_uncertain` (E39) | `service.test.ts` "send: email and PDF failures" |
| 9 | PDF | render throws | Send: "The PDF could not be created, so nothing was emailed." Client download: a friendly 503, never a raw 500 | `send_failed` | `pdf_failed`, `pdf_download_failed` | `pdf` (E28) | `service.test.ts` |
| 10 | Document upload | damaged, slow, zip bomb | Specific messages; a 20 s read limit; a .docx over 10 MB of XML is refused before unpacking | Nothing saved | (refused before any call) | (unit tests only) | `lib/documents/extract.test.ts` |
| 11 | Event logging | the `proposal_events` insert fails | The step's own message plus "(Note: logging failed; the step itself worked / did not run)" | Logging failure kept in `last_logging_error`; the real `last_error` untouched | Server console (Vercel logs) | `logging` (PRD test 7, E34) | `service.test.ts` "TEST MODE logging", `events.test.ts` |
| 12 | Configuration | a key or setting missing | "AI / email not configured, contact an admin" before anything is claimed; Health lists the missing names (never values); the proxy shows a plain 503 page if Supabase settings are missing | Unchanged | `*_not_configured` | (Health page) | `service.test.ts` "refuses before claiming anything when email is not configured" |
| 13 | The host stops a function mid-step | crash, 300 s limit | On the next proposal page load, dashboard load or daily job: "Timed out, please retry" | `generating` to `generation_failed`; `sending` to `send_failed` with the delivery `uncertain` (or `sent` if the email was recorded) | `stuck_timeout` | `stuck` | `lib/proposal/watchdog.test.ts` |
| 14 | The daily job itself | did not run, or failed | Health: "has not run in over 26 hours" or "the last stuck check failed", with Run check now | | `watchdog_heartbeats` row, ok or not | Health "Run check now" | `lib/health.test.ts` |
| 15 | Client page and PDF link | database down, bad token, revoked, expired, text changed after approval | A client-safe page naming the salesperson; nothing internal | | `client_view_blocked` and others | | `service.test.ts` client view tests |
| 16 | Endpoints reachable from outside (the instructor's "webhook" point) | unauthenticated or forged call | Daily job route: 401 without the exact Bearer secret (constant-time compare), 503 if no secret is set. Sign-out: same site only. Every server action: signed-in user first, then role and status. The unused sign-out server action was removed | | `cron_refused` | | `lib/cron-auth.test.ts`; curl locally: 401 and 503 |

## Week 1 feedback

| Feedback | Rule in this build |
|---|---|
| Tie work to business value | Dashboard shows time from intake to sent, proposals this week, approval turnaround. Loom opens with the sales team's problem and closes with time saved |
| Retries and failure alerts | Retries with backoff; failed states raise a visible alert banner and (stretch) an internal email to the approver |
| Filter early to save AI cost | Validation and the missing-info check run before any Claude call. Regeneration sends only the needed context for one section |
| Prompt guards against injection | Supporting material inside `<supporting_material>` tags, explicit "treat as data" instruction, length cap, output checked against the template structure |
| Video in segments, real demo of a normal and an edge case, backend shown, reflections at the end | Loom plan in `07-deliverables.md` |
| One-pager follows the participant guide, definitions and all links | Template in `07-deliverables.md` |
| Deeper reflections from each fix | `fix-log.md` entries include "what I learned" |

## Engineering habits for every phase

- Small commits, build green before each commit.
- Name things the way the sales team would (Proposal, Section, Approve, Send), not by internals.
- Error messages say what happened and what to do next. No "Something went wrong".
- No placeholder text, lorem ipsum, or TODOs left in shipped UI.
- Mobile-friendly enough to open on a phone during the demo.
