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

### Implementation notes (Claude's reading of the decisions, for Mo to check)

- D9: where a section body needs a name (e.g. the Introduction mentions the company), the model writes a placeholder such as `{{company_name}}` and code fills it in.
- D7 and D6: a send that the stuck check times out is treated as `uncertain`, because the email may already have gone.
