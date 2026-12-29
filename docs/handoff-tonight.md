# Handoff: build Phase 1b and Phase 2 while Mo is away (29 Dec evening)

Mo is away from the laptop until tomorrow morning and cannot answer questions or approve plans. This file replaces the usual "plan first, wait for approval" rule for Phase 1b and Phase 2 only. Everything else in CLAUDE.md still applies.

## Goal

Reach the halfway point of the build: **Phase 1b (UI foundation) and Phase 2 (MVP end to end) done**, so that one proposal can go from intake, to a Claude draft, to edits, to approval, to a real email with a client link, with every step logged. Stop there. Do not start Phase 3.

## How to work tonight

1. **Plans:** write each phase's plan to `docs/phase-notes/phase-1b-plan.md` and `docs/phase-notes/phase-2-plan.md` before building it, then build it without waiting. Mo reviews them in the morning.
2. **Design:** `docs/08-ui-ux.md` was rewritten tonight with the approved "Ocean" direction (tokens, variant shades, fonts, chips, signature elements). It replaces every earlier palette and font choice. Record it as the next decision in `decisions.md`. Earlier Phase 1b review points still apply: error toasts stay until closed, a unit test checks contrast for every pair in the token tables, and you review your own screenshots against 08 before the final 1b commit.
3. **Commits:** small commits with requirement and edge case IDs, all gates green first (lint, tsc, tests, build, check:secrets, no em dashes). **Never push.** Mo pushes in the morning.
4. **No hand steps tonight:** if Phase 2 needs a database change, write the migration file and its verify query, list it at the top of the morning summary, and keep building against the existing schema where you can. Do not ask Mo to run SQL tonight.
5. **Claude API cost:** the key has a hard $75 cap for the whole program. Use mocks in unit tests. Make at most 10 real generation calls tonight, all logged in `ai_calls`. Check https://docs.claude.com for the current Sonnet model ID and per-token prices before writing `lib/ai/pricing.ts` and the default model; `ANTHROPIC_MODEL` in the environment overrides the default.
6. **Real email:** only send test emails to `koyaops+client@gmail.com`. Never to any other address.
7. **Secrets:** never read `.env.local`. If a variable is missing, the env check names it: note it for Mo and continue with what you can.
8. **If you are blocked** (a permission prompt you cannot get past, a missing variable, a failing step you cannot fix after two honest attempts): write it down in the morning summary, commit what works, and continue with the next independent task. Do not loop.
9. **Fix log:** log every real problem in `docs/fix-log.md` honestly, after the fix is confirmed.
10. **Edge cases:** update `docs/10-edge-case-coverage.md` as rows become Tested; Phase 1b closes none, Phase 2 closes the rows listed for it there.

## For Mo to understand and defend (required)

When Phase 2 is done, write `docs/phase-notes/morning-summary.md` in plain English, no jargon without a one-line explanation:

1. **Where we are:** phases done, edge cases tested (counts from 10), commits made (list), anything not finished and why.
2. **What to do first:** hand steps (SQL to run, env vars to add, the push), in order, each with the exact clicks.
3. **What to click to see it working:** a 5-minute walkthrough of the app as each demo user.
4. **How it works, in 10 lines:** the flow from intake to email, naming the files that matter.
5. **Defend it:** 8 likely instructor questions with short answers in Mo's voice (for example: why can't the salesperson send before approval, how does the lock stop double sends, what stops Claude inventing prices, what happens if email fails, how is the key kept safe, why these colours and fonts, how is AI cost tracked, what would you improve).
6. **Decisions made tonight** that Mo has not seen yet, each with the reason.

Then stop.
