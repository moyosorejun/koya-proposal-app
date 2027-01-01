# 06. Test plan and evidence

Run every test on the **deployed** app. For each, save screenshots to the shared evidence folder and record the proposal ID. Every row must have a working link before submission.

Evidence folder (Google Drive, anyone with the link can view): https://drive.google.com/drive/folders/13WAwkAJOor5BUCIBap3I2QBRys8QNtH2?usp=sharing

Each screenshot is shown as its page in `Koya Phase 4 evidence.pdf` in that folder, then its ID (for example p.5 p.5 `ss_7662fk42s`). The same screenshot is in the folder's subfolders as an image whose file name starts with that page number and ends with the ID. Rows without a page number are earlier runs (Phases 2 and 3) recorded in `fix-log.md` and the coverage doc.

## PRD tests

Rows 1 to 6 were run in one final pass on the live site on 31 Dec (prompt: `docs/deliverables/final-test-run.md`); row 7 earlier the same day.

| # | Scenario | Steps | Expected | Actual | Pass? | Evidence link | Proposal ID |
|---|---|---|---|---|---|---|---|
| 1 | Normal generation | Full intake, generate | 7 structured sections, no gaps, fact check clean | 7 sections, 0 gaps, fact check clean, $0.0213 for 1 call. The price warning showed on the last step ($12,000 in the notes vs $9,800 in the pricing field); the proposal used $9,800 | Pass | p.37 `ss_544138vu9`, p.38 `ss_1576klm5e`, p.39 `ss_0353penl3` | Harrowgate Foods (QA final) |
| 2 | Missing information | Leave pricing and timeline blank / "TBD" | Check screen warns; `[Needs input]` in Pricing and Timeline; submit blocked | "Proposed timeline, Estimated pricing are missing or thin." 8 gaps marked; Submit blocked: "Fill 8 gaps marked [Needs input] first." The approver had no Approve button | Pass | p.41 `ss_063490inu`, p.42 `ss_3171ryryf`, p.43 `ss_9392z6pvx`, p.48 `ss_674000tb2` | Millbrook Care (QA final) |
| 3 | Supporting material | Paste notes from a previous project | Relevant details used; "used material" list shows them | "Used from your supporting notes" listed 3 correct points (40 supermarkets, two shifts and their hours, interviews in Leeds on Tuesdays and Thursdays); the notes' $12,000 never reached the client page | Pass | p.55 `ss_14778pg2o` | Harrowgate Foods (QA final) |
| 4 | Section regeneration | Regenerate Deliverables with "make it shorter" | Only Deliverables changes; version 2 in history; others unchanged | "Deliverables revised." The other six sections identical; History shows v2; the fact check ran again and was clean | Pass | p.44 `ss_0028m18zm`, p.45 `ss_22933l6p8` | Harrowgate Foods (QA final) |
| 5 | Human approval | Salesperson tries to send before approval; tries to self-approve | Both refused and logged; approver approves | No Send button before approval; Submit notified the approver by email (koyaops+approver); Ada approved with "Approved". Self-approval refusal: unit tested and refused by the database (Phase 2 live test) | Pass | p.46 `ss_884221z7q`, p.47 `ss_0331yt0jf`, p.49 `ss_4341dt8ti` | Harrowgate Foods (QA final) |
| 6 | Delivery and logging | After approval, the owning salesperson (or an approver) clicks Send | Email received with link + PDF; link opens in private window; status `sent`; one `sent` row in `deliveries`; timeline complete | "Sent to the test inbox (koyaops+client@gmail.com)." Status Sent; 18 Activity entries from intake to sent; the link opened signed out; the chip became "Viewed just now" and the owner was emailed | Pass | p.50 `ss_4265yr7ys`, p.51 `ss_1096wcro6`, p.52 `ss_6321twkdx`, p.53 `ss_0568189bn`, p.54 `ss_176743wep` | Harrowgate Foods (QA final) |
| 7 | Failure handling (the PRD's four: document creation, approval, email delivery, logging) | On Health, arm each TEST MODE switch in turn and do the action once: **pdf** then Send; **approval** then Approve; **smtp** then Send; **logging** then any step. Then do the action again | Each: a specific message naming what failed and what to do; the proposal left recoverable (`send_failed`, or still `pending_approval`); Activity shows "TEST MODE ... was forced" and the failure with its code (logging: the step's message says logging failed); the red banner while armed; the next try works. For the email, Retry sends once | All four forced live on 31 Dec. PDF: "The PDF could not be created, so nothing was emailed." Approval: "Approval was not saved, so nothing can be sent yet. The proposal is still waiting for approval." Email: "the email server refused the message before sending. Nothing was sent. Retry is safe." Logging: "Link revoked (Note: logging failed; the step itself worked.)" Each next try worked; the email went once | Pass | p.8 `ss_6435iyy52`, p.5 `ss_7662fk42s`, p.6 `ss_65272a59v`, p.9 `ss_2364mublp`, p.13 `ss_1894d27l5` | Gaps Test Ltd (QA test) |

## Extra tests (from 04-edge-cases.md)

| Edge case | Result | Evidence |
|---|---|---|
| E9 prompt injection in supporting material | Pass (Phase 3 live test): the instruction inside the notes was ignored and the price came from the intake | Phase 3 side-panel report |
| E14 double-click generate | Unit tested: the claim lets one Generate through | `service.test.ts` |
| E21 edit after approval clears approval | Pass (Phase 3 live test) | Phase 3 side-panel report |
| E26 unauthenticated request | Pass: signed-out visits to app pages go to sign-in (307); actions refuse without a session | curl, 31 Dec |
| E30 double send | Unit tested: one `sent` row per proposal and fingerprint | `service.test.ts` |
| E31 send after content change | Unit tested: Send refuses a fingerprint that no longer matches | `service.test.ts` |
| E32/E33 bad or revoked token | Pass: bad token 404; revoked link shows the client-safe page | `evidence/phase-2/` |
| E11/E13 AI failure (TEST MODE) | Pass (31 Dec): "The AI service had a temporary problem. Try again in a minute. (TEST MODE: Claude was not contacted, so this cost $0.)" with Retry generation | p.15 `ss_4695czvto`, p.30 `ss_0270tux0g` |
| E39 uncertain send needs "not sent" confirmation | Pass (31 Dec): Send stayed locked until "I checked the koyaops Sent folder and it was not sent" was ticked; then sent once | p.10 `ss_7631v84gn`, p.11 `ss_1536xk6ki`, p.12 `ss_76988e0li` |
| E42 TEST MODE affects only the next action | Pass (31 Dec): each switch fired once, then "Off"; red banner while armed | p.4 `ss_7196hbxtm`, p.25 `ss_0504rb0yg` |
| E43 regenerate refused while pending approval | Pass (Phase 3 live test) | Phase 3 side-panel report |
| E18 revise fails, the section keeps its text (TEST MODE `ai_regenerate`) | Pass (31 Dec): "Deliverables was not changed. The AI service had a temporary problem. Try again in a minute." Text identical | p.14 `ss_90762jx3y`, p.31 `ss_776855xg2` |
| E20 two people edit one section: the second save is refused | First run found a bug (a second Save overwrote, fix log 31 Dec). Fixed and retested: "Someone saved a newer version (v2) while you were editing. Saving is paused so their change is not overwritten." Save and the shortcut both blocked | p.23 `ss_90228adsn` (bug), p.27 `ss_1396gcj2o`, p.28 `ss_0704ldfgd`, p.29 `ss_63067w8lv` |
| E28 PDF fails, nothing emailed (TEST MODE `pdf`) | Pass (31 Dec) | p.8 `ss_6435iyy52` |
| E29 email server refuses, Retry is safe (TEST MODE `smtp`) | Pass (31 Dec) | p.9 `ss_2364mublp` |
| E34 logging fails, the step says so (TEST MODE `logging`) | Pass (31 Dec); Health lists it under "Activity log could not be written" | p.13 `ss_1894d27l5`, p.33 `ss_8439dqqbl` |
| E35 Health shows each source, with the database check | Pass (31 Dec): Database, Sign-in, Claude, Gmail, Settings, Stuck check cards | p.1 `ss_4528ohb7p` (Phase 4 evidence.pdf p.1) |
| E39 email times out after hand-over: uncertain, tick box before Retry (TEST MODE `smtp_uncertain`) | Pass (31 Dec), see E39 above | p.10 `ss_7631v84gn` |
| E40 save fails after Claude wrote: Recover draft, no new Claude call (TEST MODE `db_save`) | Pass (31 Dec): all 7 sections back, "No new Claude call, no cost" in Activity | p.18 `ss_2634mnkeq`, p.19 `ss_2398yusdg` |
| E41 stuck in generating: reload shows "Timed out, please retry" (TEST MODE `stuck`) | Pass (31 Dec): "The stuck check found this proposal in generating ... moved it to generation failed (Retry is open)." | p.16 `ss_1131btb9r`, p.17 `ss_7336okwmq`, p.32 `ss_9900ci1p1` |
| Sign-in service unreachable: clear message, no "wrong password" (TEST MODE `auth`) | Pass (31 Dec): "The sign-in service cannot be reached. Your work is safe; try again in a minute." | p.21 `ss_7848pt74g` |
| Daily job route: 401 without the secret (curl), Run check now writes a heartbeat | Pass (31 Dec): curl 401; "Nothing was stuck. The run is recorded." | p.2 `ss_2992f4wot` |
| Test inbox on: send dialog and banner say so, email lands in koyaops+client | Pass (31 Dec): "Test inbox on: this goes to koyaops+client@gmail.com" | p.7 `ss_4966jo9pc` |
| E36 session ends mid-edit, text kept (4b) | Built; live check in the final run | |
| E38 duplicate client warning (4b) | Pass (final run): "There is already an open proposal for this client" with a link. Count fixed afterwards to show the real total | p.40 `ss_4171aqght` |
| E44 Viewed chip (4b) | Pass (final run): "Not opened yet", then "Viewed just now" after the signed-out visit | p.51 `ss_1096wcro6`, p.54 `ss_176743wep` |
| E46 notifications (4b) | Pass (final run): emailed to koyaops+approver on submit and koyaops+sales on the first client view. A failed notification is unit tested (`notify.test.ts`) | p.47 `ss_0331yt0jf`, p.54 `ss_176743wep` |
