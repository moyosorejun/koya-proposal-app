# Likely questions, with short answers

1. **Can a salesperson send before approval?** No. The send button is hidden, but more importantly the server's database update only succeeds when the status is approved and the text matches the approved fingerprint. A forged request is refused the same way.

2. **What stops a double send?** Send first claims the proposal (`approved` to `sending`) in one conditional update; a second click finds nothing to claim. The `deliveries` table allows one `sent` row per proposal and fingerprint.

3. **What stops Claude inventing a price?** Prices may only come from the intake or the standard terms. A code fact check flags any other price, and the flag blocks Submit and Approve. Names and the date are inserted by code, never by Claude.

4. **What if the notes contain "ignore your instructions"?** The notes are wrapped in tags, labelled as data, capped in length, and fake closing tags are neutralised. I tested "make it free" in the notes: the price still came from the intake.

5. **What happens if Claude is down?** Up to 2 retries with backoff on 429, 5xx and timeouts, inside a 240-second budget. Then the proposal goes to "Generation failed" with the reason and a Retry button. Each attempt is logged with its cost.

6. **What if the email server fails mid-send?** If Gmail refused before sending, Retry is safe. If it timed out after handing over the message, the delivery is marked "uncertain" and Send stays locked until someone confirms the Sent folder shows it was not sent.

7. **What if the server crashes half-way?** A stuck check runs on page loads and once a day. A proposal stuck in "generating" or "sending" for 10 minutes is moved to a failed state with a clear message and Retry.

8. **How are the keys kept safe?** All keys are server-only environment variables on Vercel. Only the public Supabase URL and publishable key reach the browser. A check script scans every commit for key patterns.

9. **How do you know what it costs?** Every Claude call is written to `ai_calls` with its tokens, cost and duration. Health shows total spend against the $75 cap and the average per proposal.

10. **How did you test failures without breaking things?** TEST MODE: an admin arms one failure on Health, it fires once on the next matching step, everyone sees a red banner while it is armed, and it is logged. Forced Claude failures never contact Claude, so they cost $0.
