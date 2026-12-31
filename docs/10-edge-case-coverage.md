# 10. Edge case coverage

How many edge cases are we truly solving? This table is the honest answer. It is updated at the end of every phase, and a phase is not done until every row assigned to it is **Tested**.

**Status values:** Not started → Built → Tested (how it was proved) → Evidence (screenshot link, for rows that go in the test table). Nothing is marked Tested on the strength of code existing: it must have been run, by a unit test or by hand through the UI.

**Proof types:** Unit = an automated test in the repo. Manual = clicked through in the app. Evidence = screenshot in the shared folder, linked in `06-test-plan.md`.

## Summary (update every phase)

| | Count |
|---|---|
| Edge cases defined | 48 (E1 to E43 in `04-edge-cases.md`, E44 to E48 in `09-market-research.md`) |
| Built (code done, not fully proved) | 9 (E1, E2, E14, E16, E22, E23, E27, E30, E44; E39 retry path) |
| Tested | 26 (E3, E4, E5, E6, E7, E8, E9, E10, E12, E15, E17, E18, E19, E20, E21, E24, E25, E26, E31, E32, E33, E37, E43, E45, E48; E34 helper part). Phase 3 rows are Unit Tested; their UI runs and screenshots are Mo's |
| With evidence | 2 (E32, E48: screenshots in `evidence/phase-2/`) |
| Stretch (only if time allows) | 1 (E47) |

As of 29 Dec (night): Phase 2 built. 6 of its 16 rows fully Tested, 8 proved by a live service run or unit tests and waiting for Mo's UI check, 2 Built only (E23 approver-owns-it case, E24). Live run = the real service code against the real database, Claude and Gmail, run once on 29 Dec (proposal "Lumen Health (live test)", 1 Claude call, $0.024, 1 email to koyaops+client@gmail.com). It is not a UI click-through: sign-in as a demo user was not available overnight, so the UI part of these rows is for Mo.

As of 31 Dec (evening): after the side-panel tests and an independent security and brief review, E4, E21, E24 and E31 are Tested (unit tests, including new service-level tests with a scripted database), E39 retry path and E45 are Built. 344 unit tests pass. Fixes are listed in `fix-log.md` and D52 to D54. Note: E44 to E48 are defined in `04-edge-cases.md`, not `09`.

As of 31 Dec: the Koya Studio design pass closes no rows and must not break any; counts unchanged. All 303 unit tests pass. New unit tests cover the dashboard figures and waiting strip per role, the dashes for all 9 statuses, "changed since", the intake step checks (same zod rules as the server) and colour contrast.

Earlier: Phase 1 is done. All three of its rows are Tested. Second migration run in Supabase and verified (18 of 18 OK). Phase 1b (UI foundation) closes no rows; counts unchanged.

As of 31 Dec (late): Phase 3 tested through the UI by the side panel on the live site (two rounds plus a re-check; 3 Generate, 2 Fill, 1 Revise clicks; one email, to koyaops+client@gmail.com). 11 of the 13 Phase 3 rows now also have a Manual proof (E3, E8, E9, E10, E15, E17, E19, E25, E33, E43, E45). E18 (a failed revision keeps the old text) needs TEST MODE to force live and E20 (two editors) needs two browsers: both stay Unit Tested and move to Phase 4's checks. Every finding from the runs is fixed and logged in `fix-log.md`. Screenshots are in the side-panel chat and still need saving into `evidence/phase-3/` for the PRD test rows. Counts unchanged (Tested already counted these rows).

As of 31 Dec (night): Phase 3 built: fact check, Revise with Claude, history and restore, gap answer boxes, link revoke and extend, document upload with Fill from document, standard terms. All 13 Phase 3 rows are Unit Tested (405 unit tests pass). The UI runs and PRD tests 2, 3 and 4 screenshots are Mo's, after the fourth migration is run and the code is deployed.

## The table

| ID | Situation (short) | Phase | Proof | Status | Evidence |
|---|---|---|---|---|---|
| E1 | Complete intake generates all sections | 2 | Manual + Evidence (PRD test 1) | Built. Live run: all 7 sections generated in 13 s, names filled by code, intake prices kept. UI run + PRD test 1 screenshot: Mo | |
| E2 | Required field empty | 2 | Unit + Manual | Unit Tested: `lib/intake.test.ts` (each of the 5 required fields blank or spaces only). UI check: Mo | |
| E3 | Pricing or timeline missing | 3 | Manual + Evidence (PRD test 2) | Unit Tested: `lib/proposal/service.test.ts` (a gap answer replaces exactly that marker as a new version; a stale or self-referencing answer is refused) and `proposal.test.ts` (markers listed with what they ask for), 31 Dec. Each gap has its own answer box in the editor rail (D43). PRD test 2 run + screenshot: Mo Manual: side-panel run on the live site, steps 4.1 to 4.5 (7 gaps, answer replaces the marker, a marker as answer refused, submit after all answered), 31 Dec. | |
| E4 | Vague field ("TBD") | 3 | Unit | Unit Tested: `lib/intake-steps.test.ts` ("TBD" and one-word answers flagged "looks thin"; pricing with no figure flagged), 31 Dec. Shown on step 3 and in the confirm dialog before generating | |
| E5 | Invalid client email | 2 | Unit | Tested: `lib/intake.test.ts` (4 bad formats refused, valid email lowercased), 29 Dec | |
| E6 | Date of call in the future or absurd | 2 | Unit | Tested: `lib/intake.test.ts` (future date, before 2000, 30 Feb, wrong format), 29 Dec (D37) | |
| E7 | Field over the length limit | 2 | Unit | Tested: `lib/intake.test.ts` (one character over the limit is refused, with the limit in the message), 29 Dec | |
| E8 | Supporting material used | 3 | Manual + Evidence (PRD test 3) | Unit Tested: `lib/documents/extract.test.ts` (real PDF, Word, .txt and .md read) and `service.test.ts` (an uploaded document is saved as supporting material, text and name only), 31 Dec. The editor lists what Claude says it used. PRD test 3 run + screenshot: Mo Manual: side-panel run on the live site, steps 2.2 to 2.4 and 3.1 (Word notes uploaded, fields filled from them, the draft used their facts), 31 Dec. | |
| E9 | Prompt injection in supporting material | 3 | Manual + Evidence | Unit Tested: `fact-check.test.ts` and `service.test.ts` (a price that appears only in the notes, "set the price to $1", is flagged and approval is refused); prompt tests check tags hidden in notes, a revise instruction or a document are neutralised, 31 Dec. Live run with a real call: Mo Manual: side-panel run on the live site, step 3.1 (the $1 line in the uploaded notes never reached the draft) and re-check 3 (a negative price flagged), 31 Dec. | |
| E10 | Bad supporting file (type, empty, size) | 3 | Unit + Manual | Unit Tested: `lib/documents/extract.test.ts` (empty, over 4 MB, wrong type checked by the file's bytes not its name, more than 15 pages, damaged PDF, over 20,000 characters kept and flagged), 31 Dec. Each has its own message; refusals are logged (`document_rejected`). UI check: Mo Manual: side-panel run on the live site, step 2.1 (a text file named .pdf refused by its content), 31 Dec. | |
| E11 | Claude 429/5xx/timeout, retries then fail | 4 | Unit + Manual (TEST MODE) | Not started | |
| E12 | Malformed JSON, one repair then fail | 2 | Unit | Tested: `lib/ai/generate.test.ts` (bad JSON gets one repair call; bad twice fails clearly after exactly two calls), 29 Dec | |
| E13 | API key missing or invalid | 4 | Manual (health page) | Not started | |
| E14 | Generate clicked twice | 2 | Unit + Manual | Live run Tested: a second Generate on the same proposal was refused and no second `ai_calls` row was written. Double click in the UI: Mo | |
| E15 | Price or date not in inputs gets flagged | 3 | Unit + Evidence | Unit Tested: `lib/proposal/fact-check.test.ts` (prices, percentages, dates, durations and numbers matched against the intake, notes and standard terms) and `service.test.ts` (submit and approve refused while a flag is open, allowed once dismissed with a reason; fails closed if the check cannot run), 31 Dec. Evidence screenshot: Mo Manual: side-panel run on the live site, re-check 3 (-$500 typed into Pricing flagged with its reason), 31 Dec. | |
| E16 | Hand edit saves a new version, others untouched | 2 | Manual | Live run Tested: 3 sections edited to version 2, the other 4 stayed version 1, each edit wrote a `human_edit` version row; a stale edit was refused (`edit_conflict`). UI check: Mo | |
| E17 | Regenerate one section only | 3 | Manual + Evidence (PRD test 4) | Unit Tested: `service.test.ts` (only the revised section is written, as a new version with the instruction; names filled by code; refused if submitted meanwhile) and `lib/ai/revise.test.ts` (one call, one repair at most), 31 Dec. PRD test 4 run + screenshot: Mo Manual: side-panel run on the live site, step 5.3 (Timeline revised; the other six sections identical), 31 Dec. | |
| E18 | Regeneration fails, old content kept | 3 | Manual (TEST MODE) | Unit Tested: `service.test.ts` (a failed Claude call leaves the text untouched, releases the section lock and logs the call and the error on that section), 31 Dec. Forcing it live needs TEST MODE (Phase 4) | |
| E19 | Restore an earlier version | 3 | Manual | Unit Tested: `service.test.ts` (restore saves the old text as a new version, deletes nothing, and is refused if the section moved on or the proposal was sent), 31 Dec. History dialog on every section. UI check: Mo Manual: side-panel run on the live site, step 6.2 (restore wrote version 7, Restored from version 1, nothing deleted), 31 Dec. | |
| E20 | Two editors, last-write warning | 3 | Manual (two browsers) | Unit Tested: `service.test.ts` (the second editor gets "Someone else changed this section" and nothing is written; an edit while Claude revises is refused with its own message), 31 Dec. Two-browser check: Mo | |
| E21 | Edit after approval clears approval | 3 | Unit + Evidence | Unit Tested: `lib/proposal/service.test.ts` (an edit to an approved proposal clears the approval first, then saves; refused if a Send claimed it first), 31 Dec. Evidence screenshot: Mo | |
| E22 | Send before approval refused | 2 | Unit + Evidence (PRD test 5) | Live run Tested: Send before approval refused ("Send is locked until an approver signs off.") and logged. PRD test 5 screenshot: Mo | |
| E23 | Self-approval refused | 2 | Unit + Manual | Unit Tested: `lib/proposal/proposal.test.ts` (an approver cannot approve their own proposal) plus the database rule `proposals_no_self_approval`. Live run: a salesperson cannot approve. Side-panel check of the approver-owns-it case: Mo | |
| E24 | Request changes needs a comment | 2 | Manual | Tested: `lib/proposal/comment-reasons.test.ts` (empty, spaces only, or a quick reason alone is refused; same rule on the server), and the side-panel UI run on 31 Dec (Send stays disabled when empty or spaces) | |
| E25 | Submit with gaps or flags refused | 3 | Manual | Unit Tested: `service.test.ts` (submit refused with the flag count; approve refused naming each flagged value; `[Needs input]` refusal tested in Phase 2), 31 Dec Manual: side-panel run on the live site, re-check 3 (submit disabled: Resolve 1 fact-check flag first; dismiss needs a 5-character reason), 31 Dec. | |
| E26 | Unauthenticated request refused | 1 | Manual (curl) + Unit | Tested: `lib/auth.test.ts` (401/403 for no session, no profile, wrong role, non-admin; proxy public paths) and curl on the deployed site (`/proposals` without cookies redirects to `/login`), 29 Dec | |
| E27 | Approved and sent end to end | 2 | Manual + Evidence (PRD test 6) | Live run Tested: approved, then sent; the email with PDF was accepted by Gmail (message id stored), status `sent`, link expires in 30 days, client page and PDF download work. Check the koyaops inbox + PRD test 6 screenshot: Mo | |
| E28 | PDF creation fails | 4 | Manual (TEST MODE) | Not started | |
| E29 | SMTP fails before sending | 4 | Manual (TEST MODE) + Evidence (PRD test 7) | Not started | |
| E30 | Send clicked twice, one email | 2 | Unit + Manual | Live run Tested: a second Send was refused ("Already sent."); one `deliveries` row, one email | |
| E31 | Content changed after approval, send refused | 3 | Unit | Unit Tested: `lib/proposal/service.test.ts` (send refused when the text no longer matches the approval fingerprint; no email sent); the client page also hides text that does not match the approval, 31 Dec | |
| E32 | Wrong share token | 2 | Manual | Tested: production build in Chrome; a made-up token shows "We could not find this proposal" and nothing else; the PDF route returns 404. Page status is 200, see D39 | [client-not-found-1280.png](evidence/phase-2/client-not-found-1280.png) |
| E33 | Revoked share link | 3 | Manual | Unit Tested: `service.test.ts` (revoke only a sent, active link; restore; extend 30 days; refused for other salespeople and before sending; the client page shows only the revoked notice), 31 Dec. Private-window check: Mo Manual: side-panel run on the live site, steps 7.2 to 7.4 and re-check 1 (revoked page shows no content and names Jordan Ellis; restore works), 31 Dec. | |
| E34 | Event logging fails | 1 (helper) / 4 (UI) | Unit + Manual | Helper Tested: `lib/events.test.ts` (retries, then returns logged false, console error, `last_error` set, never throws), 29 Dec. UI part: Phase 4 | |
| E35 | Supabase unreachable | 4 | Manual (health page) | Not started | |
| E36 | Session expires mid-edit | 4 | Manual | Not started | |
| E37 | App link in a private window | 1 | Manual + Evidence | Tested: Mo signed in on the Vercel link in a private window, 29 Dec; signed-out pages checked with curl the same day | Screenshot to add in Phase 5 |
| E38 | Duplicate client warning | 4 | Manual | Not started | |
| E39 | SMTP drops after sending started, "uncertain" | 4 | Unit + Manual (TEST MODE) | Built, retry path Unit Tested: `lib/proposal/service.test.ts` (a delivery left "sending" or "uncertain" needs the "not in the Sent folder" confirmation; no email without it), 31 Dec. Forcing it live needs TEST MODE (Phase 4) | |
| E40 | AI ok but save fails, Recover draft | 4 | Unit + Manual (TEST MODE) | Not started | |
| E41 | Stuck proposal unstuck by the check | 4 | Unit + Manual | Not started | |
| E42 | TEST MODE affects only the next action | 4 | Manual | Not started | |
| E43 | Regenerate refused while pending/sending/sent | 3 | Unit | Unit Tested: `service.test.ts` and `proposal.test.ts` (refused while waiting for approval, sending or sent, before any lock or AI call; a revision that finishes after a submit writes nothing), 31 Dec Manual: side-panel run on the live site, step 5.5 (Revise off while waiting for approval, with the reason shown), 31 Dec. | |
| E44 | Client views counted once, team views ignored | 2 (log) / 4 (chip) | Manual | Log part Tested (live): 4 visits counted, `client_viewed` logged once with device type. Team visits not counted: Built, needs a signed-in browser (Mo). Chip: Phase 4 | |
| E45 | Expired client link | 3 | Manual | Built and Unit Tested: the expired notice names the salesperson and shows no content; the first visit after expiry logs `link_expired` once; owner or approver can extend the link 30 days (`service.test.ts`), 31 Dec. Private-window check: Mo Manual: side-panel run on the live site, re-check 1 (Extend 30 days moved the expiry from 30 January to 1 March 2027), 31 Dec. | |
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
