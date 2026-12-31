# Decisions

Mo's rulings on contradictions and open questions found in the project docs. These win over `01` to `07` (the client brief in `brief/` is never changed). Every doc listed in "Docs updated" has been changed to match.

## 28 Dec 2026: first read-through of the context docs

| # | Question | Decision | Docs updated |
|---|---|---|---|
| D1 | Who sends the email? Test 6 said "Approver sends"; E22 implied the salesperson could send after approval | Once approved, either the salesperson who owns the proposal or an approver can click Send. The server check is the same either way: status `approved` (or `send_failed` for Retry) plus a matching approval fingerprint | CLAUDE.md rule 4, 03, 04 (E22), 05, 06 (tests 5, 6) |
| D2 | Is there an admin user? A1 said two roles, but the health page and test mode are admin-only | No third account. Two demo accounts only. The approver account also gets admin access (health page, failure test mode), implemented as role `approver` plus an `is_admin` boolean on `profiles`. Test mode is clearly labelled "TEST MODE" in the UI, affects only the next action, and is logged as an event | 01 (A1, A15, new A22), 03, 04 (new E42), 05, 06 |
| D3 | Which intake fields are required? | Required: `client_name`, `client_email`, `company_name`, `date_of_call`, `salesperson_name` (defaults to the signed-in user, editable). The other six go through the gap check | 01 (A3) |
| D4 | Where are fact-check flags stored? | New `fact_check_flags` table in the Phase 1 migration (section, flagged value, reason, status open/dismissed, dismissed_by, dismiss_reason, timestamps). Also a new `deliveries` table now: proposal_id, approved_fingerprint, status (sending/sent/failed/uncertain), smtp_message_id, error_code, attempt, timestamps, with a unique rule so only one `sent` row can exist per proposal + fingerprint | 01 (A6, A18), 03, 05 |
| D5 | Regeneration lock: whole proposal (CLAUDE.md rule 5) or one section (03)? | Follow the architecture: a section-level lock via a conditional update on `locked_at`, and the proposal must be in an editable status (not `sending`, `sent` or `pending_approval`). CLAUDE.md rule 5 now says "conditional update claim" so both docs agree | CLAUDE.md rule 5, 03, 04 (new E43), 05 |
| D6 | Watchdog timing: Vercel Hobby cron runs about once a day, but "stuck" means 10 minutes | Run the stuck check on proposal page load and dashboard load, plus the daily Vercel cron. Check current Vercel docs for Hobby cron limits before writing `vercel.json` | 01 (A20), 02, 03, 04 (E41), 05 |
| D7 | Double emails after a retry | Check `deliveries` for a `sent` row first. If SMTP fails in a way where the email may already have gone (timeout or connection drop after sending started), mark the delivery `uncertain`, not `failed`. Retry then requires the user to tick "I checked the koyaops Sent folder and it was not sent", and that confirmation is logged | CLAUDE.md rule 4, 01 (A18), 03, 04 (E29, E39, E41), 05, 06 |
| D8 | Hard rule 4 allowed only `approved`; the architecture also allowed `send_failed` | Allow `approved` and `send_failed`, always with the fingerprint check | CLAUDE.md rule 4 |
| D9 | Names: the fact check did not cover names | Client name, company name, salesperson name and date of call are inserted into the document by code from the intake, never written by the model. The model writes section bodies only | CLAUDE.md rule 7, 01 (A6), 03, 07 (success criteria) |
| D10 | "AI summary" on the dashboard would add Claude calls | The summary is built from numbers in code, no AI call | 01 (A21), 02, 05 |
| D11 | "Duplicate as new version" was in no phase | Stretch goal: Phase 4, only if time allows | 03, 05 |
| D12 | One-pager length: 1 page (PRD, retro) vs 1.5 pages (07) | Aim for one page | 07 |
| D13 | Model call count vs the JSON repair retry | The JSON repair retry is the one allowed extra call | CLAUDE.md rule 9, 03 |
| D14 | Next.js 16 renamed `middleware` to `proxy` | Use `proxy.ts` and follow the installed Next.js 16 docs | 03, 05 |
| D15 | The settings deny rules covered only the Bash tool | Add matching `PowerShell(...)` deny rules for reading `.env` files | `.claude/settings.json`, `setup/claude-settings.json` |

### Implementation notes (accepted by Mo on 28 Dec, see D16)

- D9: where a section body needs a name (e.g. the Introduction mentions the company), the model writes a placeholder such as `{{company_name}}` and code fills it in.
- D7 and D6: a send that the stuck check times out is treated as `uncertain`, because the email may already have gone.

## 28 Dec 2026: Phase 1 plan review

| # | Question | Decision | Docs updated |
|---|---|---|---|
| D16 | Claude's two readings above | Both accepted: names in section bodies are `{{placeholders}}` filled in by code; a send timed out by the stuck check counts as `uncertain` | this file |
| D17 | How do changes reach the database? | Server-only writes. Signed-in users get read-only grants. Every change goes through a server action that checks the user and role first, then writes with the secret key. The browser can never write | 03, migration |
| D18 | Which proposals does a salesperson see? | The whole team sees every proposal. Only the owner or an approver can change or send one (checked in server code) | 03, migration |
| D19 | Name of the role helper | `private.user_role()`, not `current_role()` (`CURRENT_ROLE` is reserved in Postgres and easy to confuse with the built-in) | migration |
| D20 | Partial runs in the SQL Editor | The migration is wrapped in `begin; ... commit;`, so it is all-or-nothing | migration |
| D21 | The admin (secret key) client | Never carries a user session: no cookie storage, `persistSession: false`, `autoRefreshToken: false`. It stays a true service-role client, so the RLS bypass and grants work as planned | `lib/supabase/admin.ts` |
| D22 | Failed sign-ins | Logged as `sign_in_failed` with the email entered and a reason code, never the password. The screen still shows one generic message | login action |
| D23 | Cron endpoint security (Phase 4) | The cron watchdog route checks Vercel's `CRON_SECRET` in the `Authorization` header and returns 401 otherwise. `CRON_SECRET` is in `.env.example` and the Phase 0 Vercel list (type Secret). No endpoint ships without auth (Week 2 feedback) | 03, 05, `.env.example` |
| D24 | Schema access for the helper functions | `grant usage on schema private to authenticated` (usage only, no table access in that schema). Tested locally on Postgres 18: the `test_mode_flags` policy works even without it, because a policy links to the function when it is created; but calling `private.is_admin()` by name as a signed-in user fails with "permission denied for schema private" without it. Kept for those direct calls, and checked in `phase1-verify.sql` | migration, verify |

## 29 Dec 2026: UI, market research and edge case coverage

| # | Question | Decision | Docs updated |
|---|---|---|---|
| D25 | How do the new docs fit in? | `08-ui-ux.md`, `09-market-research.md` and `10-edge-case-coverage.md` join the source-of-truth list (items 9 to 11 in CLAUDE.md). Two new definition-of-done rules: every screen touched matches 08 with loading, empty, error and disabled states; every edge case assigned to the phase is Tested in 10, with the summary counts updated. New Phase 1b "UI foundation" after Phase 1. A23 to A25 (priority 1) and A26, A27 (stretch) added to the requirements; E44 to E48 to the edge cases. The Phase 1 migration had already been run, so A23 and A25 get a second small migration (`first_viewed_at`, `view_count`, `expires_at` on `proposals`) instead of editing the first. Mo asked for this as "D24"; it is D25 because D24 was already taken (schema `private` usage grant) | CLAUDE.md, 01, 04, 05, this file |
| D26 | Section count, and the details of the second migration | **Sections:** store 7 (as in 03, 04 and the database); the client page and PDF render the template's 6 numbered sections, with "2. Proposed Solution" holding Project Scope and Recommended Approach as sub-headings. **Migration** `20261229120000_client_views_and_expiry.sql`: `expires_at` stays null until the proposal is sent, and the send step sets it to 30 days after sending; `view_count` is only increased in the database (`view_count = view_count + 1`, in `record_client_view()`), never read-then-write; `proposal_events.type` is checked by a pattern, not a list, so the new types (`client_viewed`, `notification_failed`, `link_expired`, `accepted`) need no change | 03, 08, migration, verify, `docs/setup/supabase-setup.md` |

## 29 Dec 2026 (evening): Phase 1b, built overnight per `handoff-tonight.md` (Mo to review)

| # | Question | Decision | Docs updated |
|---|---|---|---|
| D27 | Nav links for pages that do not exist yet, and how to check the components | A nav link appears only once its page exists (08: no dead buttons): Proposals now, New proposal from Phase 2, Health from Phase 4, switched on in `components/shell/nav-items.ts`. An admin-only `/ui-kit` page shows every component in every state, for checking against 08 and for screenshots. The generating chip's ticking seconds are added with generation in Phase 2 | `phase-notes/phase-1b-plan.md` |
| D28 | Input outlines: 08's `line` colour (`#E4E7F0`) is 1.24:1 on white, below WCAG's 3:1 for an input's outline | Inputs use one extra token, `field` = `#828AA6` (3.4:1 on white, 3.2:1 on page). `line` stays for dividers and card borders. Checked by `lib/ui/contrast.test.ts` | 08 tokens (note), `app/globals.css`, `lib/ui/tokens.ts` |
| D29 | Which look? | The "Ocean" direction in the rewritten `08-ui-ux.md` (approved by Mo on 29 Dec) replaces every earlier palette and font choice: Funnel Display + Hanken Grotesk, primary `#2648E8`, the variant pairs, journey rail, approval seal and `koya.proposals` wordmark. A unit test checks every token pair for WCAG AA, and that `globals.css` matches `lib/ui/tokens.ts` | 08 (by Mo), `app/globals.css`, `lib/ui/tokens.ts` |

## 29 Dec 2026 (night): Phase 2, built overnight per `handoff-tonight.md` (Mo to review)

Full reasoning for D30 to D37 is in `phase-notes/phase-2-plan.md`.

| # | Question | Decision | Docs updated |
|---|---|---|---|
| D30 | Which model, and how do we get valid JSON? | `claude-sonnet-5-6` by default ($2 in / $10 out per million tokens, checked on the live pricing page on 29 Dec); `ANTHROPIC_MODEL` overrides it. Effort `medium`. JSON via the API's structured output, checked again with zod, one repair call at most | `phase-2-plan.md` |
| D31 | Background job or inside the request? | Inside the request: one server action claims, calls Claude, saves. Page `maxDuration` 300 s. First real run took 13 s | `phase-2-plan.md` |
| D32 | Store the PDF? | No. Built on demand from the stored sections (email attachment and Download). A sent proposal never changes, so both copies match. `pdf_path` stays empty | `phase-2-plan.md` |
| D33 | Who can create a proposal? | Any signed-in user with a profile; the creator owns it. Nobody approves their own | `phase-2-plan.md` |
| D34 | Editing after submit or approval | Moves the proposal back to `in_review` and clears the approval (logged). Built now because the approval fingerprint needs it | `phase-2-plan.md` |
| D35 | Submit with gaps | Refused while any `[Needs input: ...]` marker remains. The full gap screen stays in Phase 3 | `phase-2-plan.md` |
| D36 | Names in the document | The model writes `{{client_name}}` etc.; code fills them from the intake. Title, "Prepared by", date and signature are code only | `phase-2-plan.md` |
| D37 | Date of call | Between 1 Jan 2000 and today (plus one day for time zones). Future dates are blocked | `phase-2-plan.md` |
| D38 | Claude's `gaps` list counted 7 while only 4 markers were in the text (found in the first real run) | "Gaps" always means `[Needs input]` markers in the text, the count that blocks submit. Claude's own list is shown separately as "Notes from Claude" in the editor sidebar (they included a real warning: a 9-week plan cannot finish by 1 March unless it starts by 28 Dec) | `lib/proposal/service.ts`, editor page |
| D39 | A wrong client link returns HTTP 200, not 404 | Accepted. With Cache Components the page shell streams before the token is checked, so the status is already sent. The visitor sees the polite "We could not find this proposal" page, which says nothing about any proposal, and the page is `noindex`. The PDF route does return 404 | none |

## 30 Dec 2026: Mo's review after testing Phase 2

| # | Question | Decision | Docs updated |
|---|---|---|---|
| D40 | The Ocean look reads as an assignment, not a product (too grey, every screen the same weight, "AI-built" feel) | A design pass before Phase 3 ("Koya Studio"): ink on white with one brand teal, status shown as a dot plus a word, a serif for the proposal document and a plain sans for the tool, hairlines instead of heavy shadows, one action area per screen, gliding proposal covers on login and dashboard (Proposify reference). Mockup v2 in `docs/design/koya-studio-mockup.html`; **waiting for Mo's sign-off before it replaces 08** | `phase-notes/design-pass-plan.md`, mockup |
| D41 | "Demo Salesperson" would print on a client's proposal and email | Test accounts use realistic names with the role as a badge: Jordan Ellis (salesperson), Ada Okoye (approver, admin). "Demo" only appears in test-account notes, never in the product. Proposals created earlier keep the name stored on them | `supabase/seed/demo-roles.sql`, `setup/supabase-setup.md` |
| D42 | Salespeople typed prices and terms by hand, and the approver had to correct them | Approved: "Standard terms", set once by an admin (rate, guarantee, VAT, payment terms) and offered as picks on the intake. Every intake field also gets a hint and a realistic example. Values are editable examples until Koya supplies real rates | to plan with the design pass |
| D43 | How should gaps and change requests be resolved? | Phase 3 builds them as: each gap is a question with an answer box; approver comments are pinned to a section with quick reasons; "Revise with Claude" rewrites that one section using the comment (counts as a section regeneration under rule 9, about $0.01 each, estimated). "Paste call notes to fill the form" is listed as a future improvement, not built (would need a second call per proposal) | Phase 3 plan (to write) |
| D44 | Order of work | 1. realistic test names (done), 2. design pass, 3. Phase 3 reshaped as in D43 | none |
| D45 | Is the Koya Studio direction signed off? | Yes, as mockup v2.1 (30 Dec), with Mo's tweaks: a little more colour on the Proposals page (softly tinted figure cards), the document centred with contents in a top-bar menu, roles beside every name, a soft paper tint on the document. It replaces Ocean in 08; the states rules in 08 still apply | 08 (note at the top), `design-pass-plan.md` |
| D46 | Salespeople often already have the details in a document | Phase 3 adds document upload (PDF, Word, plain text or a call transcript; about 10 pages or 5 MB max). "Fill from document" makes one extra Claude call (about $0.02, estimated) that fills the 6 detail fields; the salesperson checks and edits them before Generate, and typing by hand stays available. Extracted text is stored, not the file (no Storage bucket). Same prompt-injection guard as supporting notes. **Rule 9 exception:** at most one fill call per upload, logged in `ai_calls` | Phase 3 plan (to write) |
| D47 | Voice notes? | Not built. Claude's API takes no audio, so it would need a second paid speech-to-text service, and speech-to-text is weakest on names, figures and dates, the facts our rules protect. Covered instead by transcript upload (D46) and the free dictation built into Windows (Win+H) and macOS, mentioned in a field hint | none |

## 31 Dec 2026: Koya Studio built into the app (Mo approved the build plan)

| # | Question | Decision | Docs updated |
|---|---|---|---|
| D48 | Ocean blue or Koya Studio teal for mockup v3? | Teal (Mo, 30 Dec): v3 keeps its layout, dashes, waiting strip and motion, in the v2.1 teal colours (brand #0D4651, canvas #F6F5F1, paper #FDFCF7). Every text pair is checked for WCAG AA in `lib/ui/contrast.test.ts` | mockup, `design-build-plan.md`, 08 |
| D49 | How should the intake work? | Three steps (Client, The project, Commercials), each with a hint and a realistic example per field. Each step is checked with the same zod rules the server uses before moving on; the server checks again on submit. An unfinished form is kept in the browser tab only (sessionStorage), so a reload does not lose it, and it is cleared on submit or "Start over". Nothing is saved to the database before Generate | `lib/intake-steps.ts`, intake form |
| D50 | Dashboard figures and Approvals | Figures pulled forward from A21: open drafts (with gaps), awaiting approval (oldest wait), sent in the last 7 days (with opens), average intake to sent. "Approvals" in the sidebar is a filtered view of Proposals, not a new page. The waiting strip shows each person their single most urgent job (an approver never sees their own proposals to approve) | `lib/proposal/dashboard.ts` |
| D51 | Editor layout | The proposal reads as a centred document on paper. Actions sit in the top bar; a disabled action says why. After changes are requested, text changed since the comment is highlighted. The seal stamps in only when the approval is under 90 seconds old, so it does not replay on every visit | `lib/proposal/editor-view.ts`, editor page |
| D52 | Which time zone are dates shown in? (Side-panel test from Lagos, 31 Dec) | The viewer's own: the browser stores its time zone in a cookie (`koya_tz`, no personal data) and the server formats the greeting, today's date and older dates with it. Without the cookie, or with a zone Intl does not know, London. The latest call date in the picker is the browser's local date; the server still allows today plus one day (D37). The approval date on the client's document and PDF stays the UTC date for now | `lib/time-zone.ts`, fix log |
| D53 | Independent security review, 31 Dec: what do we change? | Code (done): an edit clears the approval before it writes, and is refused if Approve or Send got there first; Approve posts the fingerprint of the text on screen and is refused if it changed; Send refuses when the delivery history cannot be read and treats a half-finished send like an uncertain one; the client page refuses text that no longer matches the approval and logs an alert; security headers (no framing by other sites, nosniff, referrer policy); `[needs input]` in any capitalisation still blocks; malformed sign-in attempts are no longer logged (they could flood the log). Database (migration `20261231120000_security_hardening.sql`, **waiting for Mo to run it**): reads need a Koya profile, not just any login in the shared Supabase project; anonymous logins get no profile; the database refuses to change section text while sending or after sent. Kept as is: raw database reasons in `last_error` (staff only, needed for debugging, R9). Later: revoke link and extend link (Phase 3), rate limiting and cached PDFs (Phase 4) | fix log, migration, `10` |
| D54 | Small lifecycle rules from the side-panel test | After an approver asks for changes, Submit needs at least one section edited since the comment (button and server). Changes are highlighted word by word. The editor lists what Claude says it used from the supporting notes (R4, E8) | fix log |
