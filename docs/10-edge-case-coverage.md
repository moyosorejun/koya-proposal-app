# Tested: client page at 375 px in Chrome, no sideways scroll, seal and sections readable | [client-375.png](evidence/phase-2/client-375.png), [client-1280.png](evidence/phase-2/client-1280.png) |Log part Tested (live): 4 visits counted, `client_viewed` logged once, with device type. Team visits not counted: Built, needs a signed-in browser (Mo). Chip: Phase 4 |  |Tested: production build in Chrome, a made-up token shows "We could not find this proposal" and nothing else; PDF route returns 404. Page status is 200, see D39 | [client-not-found-1280.png](evidence/phase-2/client-not-found-1280.png) |Live run Tested: a second Send was refused ("Already sent."); one `deliveries` row, one email |  |Live run Tested: approve, then send; email with PDF reached the Gmail server (message id stored), status `sent`, link expires in 30 days, client page and PDF download work. Check the koyaops inbox + PRD test 6 screenshot: Mo |  |Built. Comment required in the dialog and on the server (`requestChanges`); not run yet |  |Built. Live run proved a salesperson cannot approve; the approver-approving-their-own case (service check + database rule) was not run |  |Live run Tested: Send before approval refused ("Send is locked until an approver signs off.") and logged. PRD test 5 screenshot: Mo |  |Live run Tested: 3 sections edited to version 2, the other 4 stayed version 1, each edit wrote a `human_edit` version row; a stale edit was refused (`edit_conflict`). UI check: Mo |  |Live run Tested: a second Generate on the same proposal was refused ("already has a draft") and no second `ai_calls` row was written. Double click in the UI: Mo |  |Tested: `lib/ai/generate.test.ts` (bad JSON, one repair call, then a clear failure; never a third call), 29 Dec |  |Tested: `lib/intake.test.ts` (one character over the limit is refused, with the limit in the message); the field shows a count from 80%, 29 Dec |  |Tested: `lib/intake.test.ts` (future, before 2000, impossible dates such as 30 Feb, wrong format), 29 Dec (D37) |  |Tested: `lib/intake.test.ts` (bad formats refused, lowercased), 29 Dec |  |Unit Tested: `lib/intake.test.ts` (each of the 5 required fields blank or spaces only). UI check: Mo |  |10. Edge case coverage

How many edge cases are we truly solving? This table is the honest answer. It is updated at the end of every phase, and a phase is not done until every row assigned to it is **Tested**.

**Status values:** Built. Live run: all 7 sections generated in 13 s, names filled by code, intake prices kept. UI run + PRD test 1 screenshot: Mo |  |→ Built → Tested (how it was proved) → Evidence (screenshot link, for rows that go in the test table). Nothing is marked Tested on the strength of code existing: it must have been run, by a unit test or by hand through the UI.

**Proof types:** Unit = an automated test in the repo. Manual = clicked through in the app. Evidence = screenshot in the shared folder, linked in `06-test-plan.md`.

## Summary (update every phase)

| | Count |
|---|---|
| Edge cases defined | 48 (E1 to E43 in `04-edge-cases.md`, E44 to E48 in `09-market-research.md`) |
| Built (code done, not fully proved) | 10 (E1, E2, E14, E16, E22, E23, E24, E27, E30, E44: eight of them proved in the live run or by unit tests, with the UI check still owed by Mo) |
| Tested | 9 (E5, E6, E7, E12, E26, E32, E37, E48; E34 helper part) |
| With evidence | 2 (E32, E48: screenshots in `evidence/phase-2/`) |
| Stretch (only if time allows) | 1 (E47) |

As of 29 Dec (night): Phase 2 built. 6 of its 16 rows fully Tested, 8 proved by a live service run or unit tests and waiting for Mo's UI check, 2 Built only (E23 approver-owns-it case, E24). Live run = the real service code against the real database, Claude and Gmail, run once on 29 Dec (proposal "Lumen Health (live test)", 1 Claude call, $0.024, 1 email to koyaops+client@gmail.com). It is not a UI click-through: sign-in as a demo user was not available overnight, so the UI part of these rows is for Mo.

As of 31 Dec: the Koya Studio design pass closes no rows and must not break any; counts unchanged. All 303 unit tests pass. New unit tests cover the dashboard figures and waiting strip per role, the dashes for all 9 statuses, "changed since", the intake step checks (same zod rules as the server) and colour contrast.

Earlier: Phase 1 is done. All three of its rows are Tested. Second migration run in Supabase and verified (18 of 18 OK). Phase 1b (UI foundation) closes no rows; counts unchanged.

## The table

| ID | Situation (short) | Phase | Proof | Status | Evidence |
|---|---|---|---|---|---|
| E1 | Complete intake generates all sections | 2 | Manual + Evidence (PRD test 1) | Built. Live run: all 7 sections generated in 13 s, names filled by code, intake prices kept. UI run + PRD test 1 screenshot: Mo | |
| E2 | Required field empty | 2 | Unit + Manual | Unit Tested: `lib/intake.test.ts` (each of the 5 required fields blank or spaces only). UI check: Mo | |
| E3 | Pricing or timeline missing | 3 | Manual + Evidence (PRD test 2) | Not started | |
| E4 | Vague field ("TBD") | 3 | Unit | Not started | |
| E5 | Invalid client email | 2 | Unit | Tested: `lib/intake.test.ts` (4 bad formats refused, valid email lowercased), 29 Dec | |
| E6 | Date of call in the future or absurd | 2 | Unit | Tested: `lib/intake.test.ts` (future date, before 2000, 30 Feb, wrong format), 29 Dec (D37) | |
| E7 | Field over the length limit | 2 | Unit | Tested: `lib/intake.test.ts` (one character over the limit is refused, with the limit in the message), 29 Dec | |
| E8 | Supporting material used | 3 | Manual + Evidence (PRD test 3) | Not started | |
| E9 | Prompt injection in supporting material | 3 | Manual + Evidence | Not started | |
| E10 | Bad supporting file (type, empty, size) | 3 | Unit + Manual | Not started | |
| E11 | Claude 429/5xx/timeout, retries then fail | 4 | Unit + Manual (TEST MODE) | Not started | |
| E12 | Malformed JSON, one repair then fail | 2 | Unit | Tested: `lib/ai/generate.test.ts` (bad JSON gets one repair call; bad twice fails clearly after exactly two calls), 29 Dec | |
| E13 | API key missing or invalid | 4 | Manual (health page) | Not started | |
| E14 | Generate clicked twice | 2 | Unit + Manual | Live run Tested: a second Generate on the same proposal was refused and no second `ai_calls` row was written. Double click in the UI: Mo | |
| E15 | Price or date not in inputs gets flagged | 3 | Unit + Evidence | Not started | |
| E16 | Hand edit saves a new version, others untouched | 2 | Manual | Live run Tested: 3 sections edited to version 2, the other 4 stayed version 1, each edit wrote a `human_edit` version row; a stale edit was refused (`edit_conflict`). UI check: Mo | |
| E17 | Regenerate one section only | 3 | Manual + Evidence (PRD test 4) | Not started | |
| E18 | Regeneration fails, old content kept | 3 | Manual (TEST MODE) | Not started | |
| E19 | Restore an earlier version | 3 | Manual | Not started | |
| E20 | Two editors, last-write warning | 3 | Manual (two browsers) | Not started | |
| E21 | Edit after approval clears approval | 3 | Unit + Evidence | Not started | |
| E22 | Send before approval refused | 2 | Unit + Evidence (PRD test 5) | Live run Tested: Send before approval refused ("Send is locked until an approver signs off.") and logged. PRD test 5 screenshot: Mo | |
| E23 | Self-approval refused | 2 | Unit + Manual | Built. Live run proved a salesperson cannot approve; the approver-approving-their-own case (service check + database rule) was not run | |
| E24 | Request changes needs a comment | 2 | Manual | Built. Comment required in the dialog and on the server; not run yet | |
| E25 | Submit with gaps or flags refused | 3 | Manual | Not started | |
| E26 | Unauthenticated request refused | 1 | Manual (curl) + Unit | Tested: `lib/auth.test.ts` (401/403 for no session, no profile, wrong role, non-admin; proxy public paths) and curl on the deployed site (`/proposals` without cookies redirects to `/login`), 29 Dec | |
| E27 | Approved and sent end to end | 2 | Manual + Evidence (PRD test 6) | Live run Tested: approved, then sent; the email with PDF was accepted by Gmail (message id stored), status `sent`, link expires in 30 days, client page and PDF download work. Check the koyaops inbox + PRD test 6 screenshot: Mo | |
| E28 | PDF creation fails | 4 | Manual (TEST MODE) | Not started | |
| E29 | SMTP fails before sending | 4 | Manual (TEST MODE) + Evidence (PRD test 7) | Not started | |
| E30 | Send clicked twice, one email | 2 | Unit + Manual | Live run Tested: a second Send was refused ("Already sent."); one `deliveries` row, one email | |
| E31 | Content changed after approval, send refused | 3 | Unit | Not started | |
| E32 | Wrong share token | 2 | Manual | Tested: production build in Chrome; a made-up token shows "We could not find this proposal" and nothing else; the PDF route returns 404. Page status is 200, see D39 | [client-not-found-1280.png](evidence/phase-2/client-not-found-1280.png) |
| E33 | Revoked share link | 3 | Manual | Not started | |
| E34 | Event logging fails | 1 (helper) / 4 (UI) | Unit + Manual | Helper Tested: `lib/events.test.ts` (retries, then returns logged false, console error, `last_error` set, never throws), 29 Dec. UI part: Phase 4 | |
| E35 | Supabase unreachable | 4 | Manual (health page) | Not started | |
| E36 | Session expires mid-edit | 4 | Manual | Not started | |
| E37 | App link in a private window | 1 | Manual + Evidence | Tested: Mo signed in on the Vercel link in a private window, 29 Dec; signed-out pages checked with curl the same day | Screenshot to add in Phase 5 |
| E38 | Duplicate client warning | 4 | Manual | Not started | |
| E39 | SMTP drops after sending started, "uncertain" | 4 | Unit + Manual (TEST MODE) | Not started | |
| E40 | AI ok but save fails, Recover draft | 4 | Unit + Manual (TEST MODE) | Not started | |
| E41 | Stuck proposal unstuck by the check | 4 | Unit + Manual | Not started | |
| E42 | TEST MODE affects only the next action | 4 | Manual | Not started | |
| E43 | Regenerate refused while pending/sending/sent | 3 | Unit | Not started | |
| E44 | Client views counted once, team views ignored | 2 (log) / 4 (chip) | Manual | Log part Tested (live): 4 visits counted, `client_viewed` logged once with device type. Team visits not counted: Built, needs a signed-in browser (Mo). Chip: Phase 4 | |
| E45 | Expired client link | 3 | Manual | Not started | |
| E46 | Notification email fails, main action still works | 4 | Manual (TEST MODE) | Not started | |
| E47 | Client accepts twice or after revoke (stretch) | 4 stretch | Manual | Not started | |
| E48 | Client page on a phone | 2 / 4 | Manual (375px screenshot) | Tested: client page at 375 px in Chrome, no sideways scroll, seal and sections readable | [client-375.png](evidence/phase-2/client-375.png), [client-1280.png](evidence/phase-2/client-1280.png) |

## Per phase

| Phase | Rows it must close |
|---|---|
| 1 | E26, E34 (helper), E37 |
| 1b | none (UI only) |
| 2 | E1, E2, E5, E6, E7, E12, E14, E16, E22, E23, E24, E27, E30, E32, E44 (log), E48 |
| 3 | E3, E4, E8, E9, E10, E15, E17, E18, E19, E20, E21, E25, E31, E33, E43, E45 |
| 4 | E11, E13, E28, E29, E34 (UI), E35, E36, E38, E39, E40, E41, E42, E44 (chip), E46, (E47 stretch) |
