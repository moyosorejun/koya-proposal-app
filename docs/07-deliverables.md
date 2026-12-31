# 07. Deliverables and submission checklist

Due Friday 1 January 2027, 11:59 PM. Presentation the same day.

## The six deliverables

Drafts are in `docs/deliverables/` (one-pager, reflection, Loom cue cards, likely questions, and the final test-run prompt). `npm run sweep` lists every placeholder still left.

1. **Application link**: Vercel URL. Demo logins for the grader (salesperson + approver) written in the one-pager, using demo-only passwords.
2. **Generated proposal sample**: PDF downloaded from the app, plus its client link.
3. **Testing evidence**: the table from `06-test-plan.md`, every row with a link.
4. **Loom walkthrough**: see plan below.
5. **Reflection sheet**: answer each question with a specific example from the fix log.
6. **One-page documentation** (Google Doc, one page): problem and value, how it works (one diagram), stack and model choice with cost per proposal, how human control is enforced, failure handling, testing summary, all links, what I would do next.

## Success criteria (state these in the one-pager, measure them in the app)

- Time: a complete draft in under 60 seconds from clicking Generate; intake to sent in under 15 minutes of salesperson time (versus the current manual process).
- Accuracy: client name, company name, salesperson name and date of call are inserted by code from the intake, never written by the model; 100% of prices, dates and numbers in the section bodies trace back to the intake or supporting material (fact check shows zero unresolved flags); 0 proposals sent without approval.
- Reliability: every failure visible in the timeline with a cause; no proposal stuck longer than the watchdog window.
- Cost: average AI cost per proposal shown from `ai_calls`.

## Loom plan (about 5 minutes, cue cards only)

Segments, not a feature tour:
1. The problem for the sales team and what this saves (20s)
2. Normal case: intake to approved to email in the inbox (90s)
3. Edge case: missing info and a prompt injection attempt caught (60s)
4. Section regeneration and version history (40s)
5. Failure case: forced email failure, clear error, retry (40s)
6. Backend: Supabase tables, timeline, `ai_calls` cost (30s)
7. Reflection: one thing I learned, one improvement limited by cost or time (20s)

Cue cards: 3 to 5 bullets per segment, my own words, practise twice, slow down at the demo moments. Week 2 rule: no script. Practise once from the cards, then record.

## Final sweep (do not skip)

- [ ] Open the app link in a private window, log in with both demo accounts
- [ ] Open every link in the one-pager, test table and Loom description in a private window
- [ ] Search every deliverable for `[`, `TODO`, `add link`, `placeholder`, `localhost`
- [ ] No keys or passwords (other than demo logins) in any doc, screenshot or the Loom
- [ ] GitHub repo has no `.env.local`; `git log` checked
- [ ] Supabase project active (not paused) on submission day and presentation day
- [ ] Every evidence row in `06-test-plan.md` links to its screenshot (no "see folder" without a link)
- [ ] No placeholder left anywhere: `[add link]`, `TBD`, `[Needs input` in the sample proposal, empty table cells
