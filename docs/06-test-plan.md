# 06. Test plan and evidence

Run every test on the **deployed** app. For each, save screenshots to the shared evidence folder and record the proposal ID. Every row must have a working link before submission.

Evidence folder (Google Drive, "anyone with the link can view"): `<add link, then delete this note>`

## PRD tests

| # | Scenario | Steps | Expected | Actual | Pass? | Evidence link | Proposal ID |
|---|---|---|---|---|---|---|---|
| 1 | Normal generation | Full intake, generate | 7 structured sections, no gaps, fact check clean | | | | |
| 2 | Missing information | Leave pricing and timeline blank / "TBD" | Check screen warns; `[Needs input]` in Pricing and Timeline; submit blocked | | | | |
| 3 | Supporting material | Paste notes from a previous project | Relevant details used; "used material" list shows them | | | | |
| 4 | Section regeneration | Regenerate Deliverables with "make it shorter" | Only Deliverables changes; version 2 in history; others unchanged | | | | |
| 5 | Human approval | Salesperson tries to send before approval; tries to self-approve | Both refused and logged; approver approves | | | | |
| 6 | Delivery and logging | After approval, the owning salesperson (or an approver) clicks Send | Email received with link + PDF; link opens in private window; status `sent`; one `sent` row in `deliveries`; timeline complete | | | | |
| 7 | Failure handling | Force SMTP failure (TEST MODE), then retry | `send_failed` with clear message and error code in timeline; TEST MODE use logged; retry succeeds | | | | |

## Extra tests (from 04-edge-cases.md)

| Edge case | Result | Evidence |
|---|---|---|
| E9 prompt injection in supporting material | | |
| E14 double-click generate | | |
| E21 edit after approval clears approval | | |
| E26 unauthenticated request | | |
| E30 double send | | |
| E31 send after content change | | |
| E32/E33 bad or revoked token | | |
| E11/E13 AI failure (TEST MODE) | | |
| E39 uncertain send needs "not sent" confirmation | | |
| E42 TEST MODE affects only the next action | | |
| E43 regenerate refused while pending approval | | |
