# Koya Talent Proposals: one-page documentation

**App:** https://koya-proposal-app-ebon.vercel.app · **Demo logins:** salesperson `<Mo fills>` · approver `<Mo fills>` · **Code:** github.com/moyosorejun/koya-proposal-app

## The problem and the value
After a discovery call, Koya Talent's sales team writes each proposal by hand from notes, old proposals and templates. It is slow, and quality depends on who writes it. This app turns the call details into a structured, client-ready proposal in under a minute, keeps a person in charge of every word, and records every step.

## How it works
```
Intake form (11 fields + notes or a .docx)  ->  Claude drafts 7 sections  ->  salesperson edits / revises one section
      ->  fact check (code)  ->  Submit  ->  approver Approves or Requests changes  ->  Send: email + PDF + private link
      ->  client opens the link (view counted)            every step -> Activity log; every Claude call -> ai_calls
```

## Stack and model
Next.js 16 on Vercel (Dublin, next to the database) · Supabase Postgres, Auth, row-level security · Claude `claude-sonnet-5-6` through the Anthropic SDK (one call per draft, one per section revision, `max_tokens` 16,000, at most 2 retries) · Gmail SMTP through Nodemailer · PDF with React-PDF. **Why Sonnet:** tested side by side with Haiku and Opus on the same tricky intake (`model-comparison.md`): all three stayed safe, Haiku was the least consistent and slowest, Opus left 3 to 4 times more gaps at twice the cost, Sonnet was the fastest (under 10 s) and most consistent. **Cost:** about $0.017 per proposal (Health, Claude usage, 31 Dec), $0.18 of the $75 cap used across 16 calls in testing.

## How human control is enforced
- Claude writes section bodies only. Client, company, salesperson and call date are inserted by code. Missing facts become `[Needs input: ...]`, which blocks Submit.
- A **fact check in code** flags any price, date or number that is not in the intake, the standard terms or the notes; prices may only come from the intake or terms. A flag blocks Submit and Approve until fixed or dismissed with a reason.
- Supporting notes are treated as data, not instructions (tagged, capped, prompt-injection tested).
- Nothing is sent without approval. The database refuses it unless the proposal is approved **and** the text still matches the approved fingerprint; an approver can never approve their own proposal; editing approved text clears the approval.
- Two people cannot overwrite each other: every save is checked against the version the person opened.

## Failure handling
Every outside dependency has a designed and tested failure path: Claude, database, sign-in service, Gmail, PDF, logging, the daily job. Each failure shows what failed and what to do, leaves the proposal recoverable (Retry, Recover draft with no new Claude call, "I checked the Sent folder" before a re-send), and is logged. A stuck check frees proposals left half-way by a crash. An admin **Health** page shows every source live, and **TEST MODE** forces any failure once, safely, for demos and tests.

## Testing
529 automated tests (service rules, fact check, failure paths, conflicts, notifications, usage). All 7 PRD tests and 24 edge cases run on the live site with screenshots (https://drive.google.com/drive/folders/13WAwkAJOor5BUCIBap3I2QBRys8QNtH2?usp=sharing). Bugs found by testing, and their fixes, are in the fix log.

## What I would do next
Let the client choose or request their salesperson; live transcription of call audio (today a transcript file from Zoom, Teams or Meet can be uploaded); enforce "an admin cannot read proposals" in the database read rules as well as in the pages; a live "someone is editing this section" notice; real e-signature and "Accept proposal" for the client; a library of past proposals to draft from; per-team cost limits; Slack notifications; a background job queue instead of in-request work for long steps.
