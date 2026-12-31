# Reflection sheet: draft answers (map them onto the sheet's own questions)

Each answer uses a real example from `docs/fix-log.md`, so it can be checked.

**What went well?**
Putting the rules in the database and the server, not just the buttons. Sending is refused unless the proposal is approved and its text still matches the approved fingerprint, so even a forged request cannot send unapproved text. In testing, every forced failure (PDF, approval, email, logging) left the proposal recoverable with a clear message, on the first live run.

**What was hard, and how did you solve it?**
Two people editing the same section. The server refused the second save correctly, but a second click on Save went through and wiped out the colleague's edit. The cause was in the browser: after the refusal the page refreshed and the form picked up the new version number under the old text. The fix was to always send the version the person started from, and to pause Save with clear choices when a newer version arrives. The lesson: a server check is only as good as the value the browser sends it, so test the form too, not just the server.

**How did you keep the AI from inventing facts?**
Names and the call date are inserted by code. Claude writes section bodies only. Missing facts become `[Needs input]` markers that block Submit. A fact check in code compares every price, date and number with the intake, and flags anything new. Prices can never come from the supporting notes, because a note could say "make it free" (I tested exactly that).

**How did you handle failures?**
I listed every outside service (Claude, database, sign-in, Gmail, PDF, logging, the daily job) and designed what happens when each one is down. For example, when Claude has written a draft but the database save fails, the answer is kept and "Recover draft" rebuilds it with no new paid call. TEST MODE forces each failure once, safely, so I could prove each path on the live site.

**What would you do differently?**
Test with two real people earlier, and in the browser, not only with unit tests. Several bugs (the double save, a success message that never showed because its button disappeared, an old error left on screen) only appeared when someone used the real screens.

**What would you build next, and what limited you?**
A client "Accept proposal" step, a library of past proposals to draft from, and a background job queue for long steps. Time and the $75 API budget limited live testing, so most failure paths are proved with TEST MODE, which costs $0, rather than with real outages.

**What did you learn about building with AI?**
The model is the easy part. The work is in the rules around it: what it may write, what code must insert, how a person checks it, and what happens when it, or anything else, fails.
