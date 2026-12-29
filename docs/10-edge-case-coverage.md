# 10. Edge case coverage

How many edge cases are we truly solving? This table is the honest answer. It is updated at the end of every phase, and a phase is not done until every row assigned to it is **Tested**.

**Status values:** Not started → Built → Tested (how it was proved) → Evidence (screenshot link, for rows that go in the test table). Nothing is marked Tested on the strength of code existing: it must have been run, by a unit test or by hand through the UI.

**Proof types:** Unit = an automated test in the repo. Manual = clicked through in the app. Evidence = screenshot in the shared folder, linked in `06-test-plan.md`.

## Summary (update every phase)

| | Count |
|---|---|
| Edge cases defined | 48 (E1 to E43 in `04-edge-cases.md`, E44 to E48 in `09-market-research.md`) |
| Built | 0 |
| Tested | 3 (E26, E37; E34 helper part, the UI part is Phase 4) |
| With evidence | 0 |
| Stretch (only if time allows) | 1 (E47) |

As of 29 Dec: Phase 1 is done. All three of its rows are Tested. Second migration run in Supabase and verified (18 of 18 OK). Phase 1b (UI foundation) closes no rows; counts unchanged.

## The table

| ID | Situation (short) | Phase | Proof | Status | Evidence |
|---|---|---|---|---|---|
| E1 | Complete intake generates all sections | 2 | Manual + Evidence (PRD test 1) | Not started | |
| E2 | Required field empty | 2 | Unit + Manual | Not started | |
| E3 | Pricing or timeline missing | 3 | Manual + Evidence (PRD test 2) | Not started | |
| E4 | Vague field ("TBD") | 3 | Unit | Not started | |
| E5 | Invalid client email | 2 | Unit | Not started | |
| E6 | Date of call in the future or absurd | 2 | Unit | Not started | |
| E7 | Field over the length limit | 2 | Unit | Not started | |
| E8 | Supporting material used | 3 | Manual + Evidence (PRD test 3) | Not started | |
| E9 | Prompt injection in supporting material | 3 | Manual + Evidence | Not started | |
| E10 | Bad supporting file (type, empty, size) | 3 | Unit + Manual | Not started | |
| E11 | Claude 429/5xx/timeout, retries then fail | 4 | Unit + Manual (TEST MODE) | Not started | |
| E12 | Malformed JSON, one repair then fail | 2 | Unit | Not started | |
| E13 | API key missing or invalid | 4 | Manual (health page) | Not started | |
| E14 | Generate clicked twice | 2 | Unit + Manual | Not started | |
| E15 | Price or date not in inputs gets flagged | 3 | Unit + Evidence | Not started | |
| E16 | Hand edit saves a new version, others untouched | 2 | Manual | Not started | |
| E17 | Regenerate one section only | 3 | Manual + Evidence (PRD test 4) | Not started | |
| E18 | Regeneration fails, old content kept | 3 | Manual (TEST MODE) | Not started | |
| E19 | Restore an earlier version | 3 | Manual | Not started | |
| E20 | Two editors, last-write warning | 3 | Manual (two browsers) | Not started | |
| E21 | Edit after approval clears approval | 3 | Unit + Evidence | Not started | |
| E22 | Send before approval refused | 2 | Unit + Evidence (PRD test 5) | Not started | |
| E23 | Self-approval refused | 2 | Unit + Manual | Not started | |
| E24 | Request changes needs a comment | 2 | Manual | Not started | |
| E25 | Submit with gaps or flags refused | 3 | Manual | Not started | |
| E26 | Unauthenticated request refused | 1 | Manual (curl) + Unit | Tested: `lib/auth.test.ts` (401/403 for no session, no profile, wrong role, non-admin; proxy public paths) and curl on the deployed site (`/proposals` without cookies redirects to `/login`), 29 Dec | |
| E27 | Approved and sent end to end | 2 | Manual + Evidence (PRD test 6) | Not started | |
| E28 | PDF creation fails | 4 | Manual (TEST MODE) | Not started | |
| E29 | SMTP fails before sending | 4 | Manual (TEST MODE) + Evidence (PRD test 7) | Not started | |
| E30 | Send clicked twice, one email | 2 | Unit + Manual | Not started | |
| E31 | Content changed after approval, send refused | 3 | Unit | Not started | |
| E32 | Wrong share token | 2 | Manual | Not started | |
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
| E44 | Client views counted once, team views ignored | 2 (log) / 4 (chip) | Manual | Not started | |
| E45 | Expired client link | 3 | Manual | Not started | |
| E46 | Notification email fails, main action still works | 4 | Manual (TEST MODE) | Not started | |
| E47 | Client accepts twice or after revoke (stretch) | 4 stretch | Manual | Not started | |
| E48 | Client page on a phone | 2 / 4 | Manual (375px screenshot) | Not started | |

## Per phase

| Phase | Rows it must close |
|---|---|
| 1 | E26, E34 (helper), E37 |
| 1b | none (UI only) |
| 2 | E1, E2, E5, E6, E7, E12, E14, E16, E22, E23, E24, E27, E30, E32, E44 (log), E48 |
| 3 | E3, E4, E8, E9, E10, E15, E17, E18, E19, E20, E21, E25, E31, E33, E43, E45 |
| 4 | E11, E13, E28, E29, E34 (UI), E35, E36, E38, E39, E40, E41, E42, E44 (chip), E46, (E47 stretch) |
