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
| 7 | Failure handling (the PRD's four: document creation, approval, email delivery, logging) | On Health, arm each TEST MODE switch in turn and do the action once: **pdf** then Send; **approval** then Approve; **smtp** then Send; **logging** then any step. Then do the action again | Each: a specific message naming what failed and what to do; the proposal left recoverable (`send_failed`, or still `pending_approval`); Activity shows "TEST MODE ... was forced" and the failure with its code (logging: the step's message says logging failed); the red banner while armed; the next try works. For the email, Retry sends once | | | | |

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
| E18 revise fails, the section keeps its text (TEST MODE `ai_regenerate`) | | |
| E20 two people edit one section: the second save is refused with "someone else changed this section" (private window for the second account) | | |
| E28 PDF fails, nothing emailed (TEST MODE `pdf`) | | |
| E29 email server refuses, Retry is safe (TEST MODE `smtp`) | | |
| E34 logging fails, the step says so (TEST MODE `logging`) | | |
| E35 Health shows each source, with the database check | | |
| E39 email times out after hand-over: uncertain, tick box before Retry (TEST MODE `smtp_uncertain`) | | |
| E40 save fails after Claude wrote: Recover draft, no new Claude call (TEST MODE `db_save`) | | |
| E41 stuck in generating: reload shows "Timed out, please retry" (TEST MODE `stuck`) | | |
| Sign-in service unreachable: clear message, no "wrong password" (TEST MODE `auth`) | | |
| Daily job route: 401 without the secret (curl), Run check now writes a heartbeat | | |
| Test inbox on: send dialog and banner say so, email lands in koyaops+client | | |
