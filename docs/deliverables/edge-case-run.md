# Edge-case run: prompt for the side panel (live site, about 20 minutes)

Closes the six edge cases still at Built that can be proved through the UI: E2, E14, E16, E23, E30, E36. Budget: 1 real Claude call and 1 real email, to koyaops+client@gmail.com. Mo switches accounts twice and signs in again once (E36).

---

Test six edge cases on https://koya-proposal-app-ebon.vercel.app (press Ctrl+F5 first). For each step report what you did, the exact message on screen, Pass or Fail, the newest Activity entry, and a screenshot. Never type a password: ask me to sign in or switch accounts. Click Generate at most once in total and Send at most once in total (a double click counts as one). The only email address you may type is koyaops+client@gmail.com.

**As Jordan (salesperson):**

1. **E2, required field empty.** Click New proposal. Leave the client name empty (or type only spaces) and try to go to the next step. Expect a clear message naming the field, and the form does not move on. Then fill it in and check the message goes away.
2. **E14, Generate clicked twice.** Finish that intake: company "Brookline Logistics (QA edge)", contact "Sam Hale", client email koyaops+client@gmail.com, a realistic recruitment brief (two warehouse supervisors in Leeds, start February 2027), timeline "8 weeks", price "$7,500 fixed fee". On the last step a duplicate warning may appear because the test email is shared: note it and carry on. **Double-click Generate quickly.** Expect one draft only. Then check: Activity shows one "Draft generated" entry, and the rail says "Claude cost for this proposal" over **1 call**.
3. **E16, hand edit.** On that proposal, Edit the Introduction: add the sentence "We look forward to working with you." and Save. Expect Introduction to show v2 · Edited, the other sections still v1, and History on Introduction to show 2 versions.
4. **E36, session lost mid-edit.** Click Edit on Next Steps and type "EDGE RUN UNSAVED TEXT" at the end. Do not save. Open a **second tab** on the same site and click Sign out there. Go back to the first tab and click Save. Expect a message that you are signed out (or the sign-in page). **Ask me to sign in as Jordan again.** Then open the proposal, click Edit on Next Steps. Expect an offer to restore the unsaved text ("Restore it", with the time). Click it, check the text is back, then click Cancel (do not save it).
5. Submit the proposal for approval. Expect "Submitted".

**Ask me to switch to Ada (approver).**

6. **E23, approver cannot approve their own proposal.** Open "Ada own (QA test)" (created by Ada). If it is In review, Submit it for approval first (if Submit is blocked, report the reason and skip to step 7). When it is Awaiting approval, expect **no Approve button** and the note "You created this proposal, so another approver must approve it."
7. **E30, Send clicked twice.** Open "Brookline Logistics (QA edge)" and Approve it. Click Send to client, then **double-click "Send email"** in the dialog. Expect one "Sent" message, status Sent, and in Activity exactly **one** "Emailed to koyaops+client@gmail.com" entry (attempt 1). If a second attempt shows, report it as a Fail.

Report a table of the 7 steps with the edge-case ID, then any problems, most important first.
