# 01. Requirements

Every feature, test and commit should point to one of these IDs. R = straight from the PRD. A = critical additions (from instructor feedback or needed to make the R items safe and gradable).

## R: from the PRD

| ID | Requirement | PRD test |
|---|---|---|
| R1 | Intake form with all 11 fields from `brief/assets/intake-form-fields.md`: client_name, client_email, company_name, date_of_call, salesperson_name, client_needs_summary, project_scope, goals_and_objectives, recommended_services, proposed_timeline, estimated_pricing | 1 |
| R2 | Claude API generates proposal content following `brief/assets/proposal-template.md`: Introduction, Proposed Solution (Project Scope, Recommended Approach), Deliverables, Timeline, Pricing, Next Steps, signed Koya Talent | 1 |
| R3 | Missing important details: ask for clarification, mark the gap, never make unsupported assumptions | 2 |
| R4 | Optional supporting material (pasted notes, old proposal text, uploaded .txt/.md/.pdf) is used in a relevant way | 3 |
| R5 | Salesperson can edit any section by hand and regenerate one section (with an optional instruction) without losing the others | 4 |
| R6 | Internal approval before anything reaches the client | 5 |
| R7 | Approved proposal is exported (PDF + hosted page) and sent to the client using `brief/assets/client-email-template.md` | 6 |
| R8 | Every proposal is logged in one central place (status, who, when, version, delivery result) | 6 |
| R9 | Failures in document creation, approval, email or logging are clear enough to debug | 7 |
| R10 | Deployed web app with a shareable link that works in a private browser window | deliverable |

## A: critical additions

| ID | Addition | Why |
|---|---|---|
| A1 | Sign-in required, no public sign-up. Two roles: `salesperson`, `approver`. Two seeded demo accounts for the grader, no third account. The approver account also has `is_admin` (health page, TEST MODE). | Week 2: every endpoint authenticated |
| A2 | A salesperson cannot approve their own proposal | Real approval, not a rubber stamp |
| A3 | Server-side validation (zod) of every input: required fields (client_name, client_email, company_name, date_of_call, salesperson_name; salesperson_name defaults to the signed-in user and is editable; the other six go through the gap check in A4), email format, date not in the far future, length limits | Filter early, save AI cost |
| A4 | Missing or vague fields produce a pre-generation check screen: "These fields are missing or thin. Generate with gaps marked, or fill them in first?" | R3 done properly, saves tokens |
| A5 | Every `[Needs input: ...]` marker blocks approval and is highlighted in the editor | Never send an unsupported claim |
| A6 | Deterministic fact check after generation: every money amount, percentage and date in the section bodies must appear in the intake or supporting material; anything else is flagged and stored in `fact_check_flags`. Names and the date of call are inserted by code from the intake, never written by the model | Week 2 strength: AI output labelled as checked |
| A7 | Version history per section (who, when, AI or human, instruction used). Can restore an earlier version | R5 without loss |
| A8 | Editing after approval cancels the approval (content fingerprint) | Approval stays meaningful |
| A9 | Run lock: generate, regenerate, approve and send cannot overlap or double-fire | Week 2: no run lock |
| A10 | Retries with backoff on Claude and email, then a clear failed state with a Retry button | Week 1 + Week 2: error path after retries |
| A11 | `ai_calls` log with tokens, estimated cost and duration; a small usage panel | $75 cap awareness, cost story for the Loom |
| A12 | Client link is an unguessable token, read-only, shows only sent proposals, can be revoked | Secure delivery |
| A13 | Prompt-injection guard on supporting material | Week 1 feedback |
| A14 | Activity timeline on each proposal (from `proposal_events`) and a dashboard list with status filters | Debuggable, demo-friendly |
| A15 | Health check page for admins (the approver demo account, via `is_admin`): database, Claude key present, SMTP reachable (no secrets shown) | Fast diagnosis during the demo |
| A16 | Approver can "Request changes" with a required comment, which goes back to the salesperson | Realistic approval loop |
| A17 | Keys only in env (local `.env.local`, Vercel env vars). `.env.example` lists names only | Week 2: key typed into a node |
| A18 | Duplicate checks: warn on an open proposal for the same client email + company in the last 14 days; one email per approved version, enforced by the `deliveries` table (only one `sent` row per proposal + fingerprint). If SMTP fails in a way where the email may already have gone, the delivery is `uncertain` and Retry needs a logged "not sent" confirmation | Week 2 retro: duplicates |
| A19 | Save steps retried too; AI output kept if the save fails so it can be recovered without a second Claude call | Week 2 retro: failure path |
| A20 | Stuck check on proposal page load and dashboard load, plus a daily scheduled watchdog (Vercel cron): fails stuck proposals with a reason, writes a heartbeat; health page shows last heartbeat | Week 2 retro: always on |
| A21 | Measured success criteria shown on the dashboard: time from intake to draft, intake to sent, fact-check flags per proposal. The summary line is built from these numbers in code, no AI call | Week 2 retro: success criteria, dashboard design |
| A22 | Admin-only TEST MODE to force a failure (e.g. SMTP, AI) for the demo: clearly labelled "TEST MODE" in the UI, affects only the next action, never touches real keys, logged as events | Show one failure live in the Loom |
| A23 | **Priority 1.** Client view tracking: the first time the client page opens, log a `client_viewed` event (time, device type, no IP stored) and show "Viewed 2h ago" next to the Sent chip. Later views add to a count. Signed-in team members opening the link do not count. Needs `first_viewed_at` and `view_count` on `proposals` (second migration, D25). Phase 2 (page), Phase 4 (chip) | Market research (09): every major tool tracks views so the salesperson can follow up at the right time |
| A24 | **Priority 1.** Internal notifications by email: the approver gets an email when a proposal is submitted; the owner gets one when it is approved, has changes requested, or is first viewed by the client. A failed notification is logged (`notification_failed`) and never blocks the main action. Phase 4 | Market research (09): people are notified instead of checking |
| A25 | **Priority 1.** Link expiry: client links expire 30 days after sending (configurable). The expired page shows no content and offers the salesperson's name to contact; the event is logged. Revoke stays available. Needs `expires_at` on `proposals` (second migration, D25). Phase 3 | Market research (09): pricing should not circulate forever |
| A26 | **Stretch (priority 2).** Client "Accept proposal": the client types their name, the acceptance is logged and the owner notified. Clearly labelled as an acceptance record, not a legal e-signature. Phase 4, only if time allows | Market research (09) |
| A27 | **Stretch (priority 2).** Reuse a past proposal as supporting material: pick a sent proposal from a list to ground a new one. Phase 4, only if time allows | Market research (09): content libraries |
