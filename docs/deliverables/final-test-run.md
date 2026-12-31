# Final test run: prompt for the side panel (live site, about 25 minutes)

Paste the block below into the side panel. It needs Mo to switch accounts twice. Budget: at most 3 real Claude calls and 2 real emails, all emails to koyaops+client@gmail.com.

---

Run the 7 PRD tests and the Phase 4b checks on https://koya-proposal-app-ebon.vercel.app (press Ctrl+F5 first). Name every proposal you create "<Company> (QA final)". For each step report: what you did, the exact message, Pass or Fail, the newest Activity entry, and a screenshot. Never type a password: ask me to switch accounts. Send emails only to koyaops+client@gmail.com. At most 3 Generate clicks and 2 Sends.

**As Jordan (salesperson):**
1. PRD 1, normal: New proposal with every field filled (a realistic recruitment brief, price "$9,800 fixed fee"). In the notes add "Budget discussed: $12,000." On the last step, check that the **price warning** appears (4b). Click Generate. Expect 7 sections, no [Needs input], the fact check clean, and "Claude cost for this proposal" in the side panel.
2. **Duplicate warning (E38):** start another new proposal with the same company name and go to the last step. Expect the "open proposal for this client" warning with a link. Do not generate; leave the page.
3. PRD 2, missing info: a new proposal with pricing and timeline left as "TBD". Generate (Claude call 2). Expect the warning before generating, [Needs input] markers in Pricing and Timeline, and Submit blocked with a reason.
4. PRD 4, revise: on proposal 1, Revise "Deliverables" with "make it shorter" (Claude call 3). Expect only Deliverables to change, and History to show version 2.
5. PRD 5, part 1: on proposal 1, check that there is no Send button before approval. Submit for approval. Expect "Submitted" and, in Activity, "Notification emailed to koyaops+...". (If the approver's address is not a koyaops+ address, expect "notification_skipped" instead: that is by design.)

**Ask me to switch to Ada (approver).**

6. PRD 5, part 2: open proposal 3 (Jordan's, in review) and check Ada cannot approve something not submitted. Open proposal 1 and Approve. Expect the green "Approved" message.
7. PRD 6, send: Send proposal 1 (email 1). Expect "Sent to the test inbox", status Sent, the chip "Not opened yet", and Activity complete from intake to sent.
8. Open the client link from Activity, or the email if you can see it, in a **private window**. Then reload the proposal page: expect the chip "Viewed just now". Activity: "The client opened the proposal for the first time" and a notification to the owner.
9. PRD 3, supporting material: on proposal 1, check "Used from your supporting notes" lists what Claude took from the notes.
10. On Health: the "Claude usage" card shows spend, calls and the average per proposal. Read me the numbers.

Report a table of all 10 steps, then any problems, most important first.
