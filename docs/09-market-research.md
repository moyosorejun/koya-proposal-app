# 09. Market research: how existing proposal tools work, and what we take from them

Researched 29 Dec 2026 from the vendors' own pages and review sites (links at the end). Goal: know what a real sales team already expects, borrow what fits this brief, and be able to say in the presentation where this app is deliberately different.

## The tools

| Tool | What it is known for | Approvals | Automation | Tracking after sending |
|---|---|---|---|---|
| PandaDoc | All-in-one documents: templates, content library, e-sign, payments, CRM | Internal sign-off routed to set approvers, in a set order, before the document goes out | Workflow automations for routing, reminders and renewals; rules-based "smart content" | Views and interactions, e.g. when a proposal is opened and how signing is progressing |
| Proposify | Branded proposals with tight content control | Approval when a proposal has a discount, custom pricing, unusual terms or scope changes | Variables auto-filled from CRM data (client names, project details, pricing, dates); pre-approved pricing with locked fields | Section-by-section engagement and drop-off points |
| Qwilr | Proposals as interactive web pages | Team approvals (recent) | Playbook guardrails built into templates | Notifications when viewed, signed, stalled while signing, or opened by a new viewer; link expiry and password protection |
| Loopio / Responsive (RFP tools) | Answering long RFPs from an approved answer library | Structured review stages | AI drafts from the company's own vetted content library | Win-rate and content-reuse reporting |

## What they do well (the patterns)

1. **Approval is a gate, not a suggestion.** Every serious tool routes the proposal to an approver before it reaches the client. Ours does the same, enforced on the server.
2. **Facts come from a trusted source.** Variables and approved content libraries fill names, prices and dates. Ours: names and dates are filled by code from the intake; prices must trace back to the inputs (fact check).
3. **The work does not end at "sent".** The selling point of all three is knowing when the client opened it, so the salesperson can follow up at the right time.
4. **Links are controlled.** Link expiry and revocation protect pricing that should not circulate forever.
5. **People are notified instead of checking.** Approvers hear when something needs them; salespeople hear when it is approved or viewed.

## Their gaps (where AI proposal tools are criticised)

- **Accuracy.** G2's top-rated AI proposal tool lists "Inaccurate Responses" and "AI Inaccuracy" among its most common complaints. RFP vendors warn about occasional inaccuracies and generic language in AI output.
- **Generic writing.** Reviews of AI writers note generic content that needs more refinement, and template tools reduce to filling in blanks.
- **Price and setup.** These are paid, per-seat platforms built for large teams, with a lot of setup before the first proposal.
- **The AI is a writer, not a checker.** Most tools help write faster; few show the salesperson which claims are unsupported before an approver sees it.

## What this app does differently (say this in the presentation)

| Gap in the market | Our answer | Where |
|---|---|---|
| AI invents or guesses details | Gaps become `[Needs input: …]` and block submission; a code fact check flags any price or date not in the inputs | A4, A5, A6 |
| Generic text | Generation is grounded in the intake and the client's own notes, and the salesperson regenerates one section with a specific instruction | R4, R5 |
| One bad regeneration ruins the draft | Every section has versions with restore | A7 |
| Approval that can be bypassed or goes stale | Server-side gate plus an approval fingerprint: any edit after approval cancels it | R6, A8 |
| Unknown delivery state | Each send is a delivery record, with an "uncertain" state when the email may have gone | E39 |
| AI cost hidden | Tokens and cost per proposal shown on the dashboard | A11 |

## What we adopt (added to the build)

Priority 1 means it is in scope this week; priority 2 only if Phase 4 finishes early.

| ID | Feature | Borrowed from | Priority | Phase |
|---|---|---|---|---|
| A23 | **Client view tracking.** The first time the client page opens, log a `client_viewed` event (time, device type, no IP stored) and show "Viewed 2h ago" next to the Sent chip. Signed-in team members opening the link do not count | Qwilr, PandaDoc, Proposify | 1 | 2 (page) and 4 (chip) |
| A24 | **Internal notifications by email.** Approver gets an email when a proposal is submitted; the owner gets one when it is approved, has changes requested, or is first viewed by the client. A failed notification is logged but never blocks the main action | PandaDoc, Proposify | 1 | 4 |
| A25 | **Link expiry.** Client links expire 30 days after sending (configurable); the expired page offers to contact the salesperson. Revoke stays available | Qwilr | 1 | 3 |
| A26 | **Client "Accept proposal".** A button on the client page: the client types their name, the acceptance is logged and the owner notified. Clearly labelled as an acceptance record, not a legal e-signature | Qwilr, PandaDoc | 2 | 4 stretch |
| A27 | **Reuse a past proposal as supporting material.** Pick a sent proposal from a list to ground a new one | PandaDoc / Proposify content libraries | 2 | 4 stretch |

Out of scope on purpose (say why if asked): e-signatures with legal weight, payments, CRM sync, interactive pricing. They need paid services or legal review beyond a one-week build, and the brief does not ask for them.

## New edge cases from this research

| ID | Situation | Expected behaviour |
|---|---|---|
| E44 | Client opens the link several times, or a signed-in teammate opens it | Only the first client view sets "viewed"; later views add to a count; team views are ignored |
| E45 | Client opens an expired link | "This proposal link has expired" page with the salesperson's name to contact; no content shown; event logged |
| E46 | Notification email fails (e.g. SMTP down) when a proposal is submitted | Submission still succeeds; `notification_failed` event logged and shown in the activity list |
| E47 | Client accepts twice, or accepts after the link was revoked (if A26 is built) | First acceptance kept; second shows "already accepted"; revoked link cannot accept |
| E48 | Client page opened on a phone | Layout readable at 375px, PDF download works |

## Sources

- [PandaDoc: approval workflow software](https://www.pandadoc.com/workflow-approval-software/?lng=en-US)
- [PandaDoc: sales proposal software](https://pandadoc.com/sales-proposal-software)
- [The Digital Project Manager: PandaDoc review](https://thedigitalprojectmanager.com/tools/pandadoc-review/)
- [Proposify: is Proposify right for you](https://www.proposify.com/blog/is-proposify-right-for-you)
- [Proposify: document automation](https://www.proposify.com/document-automation)
- [Proposify vs PandaDoc](https://www.proposify.com/alternatives/pandadoc)
- [Qwilr: analytics and notifications](https://qwilr.com/product/analytics)
- [Qwilr: interactive proposal software](https://qwilr.com/welcome/coldiq/)
- [G2: AI proposal generator category](https://g2.com/categories/ai-proposal-generator-tools)
- [Responsive: which AI proposal generator should you use](https://www.responsive.io/blog/which-ai-proposal-generator-should-you-use)
- [G2: AutogenAI reviews](https://www.g2.com/products/autogenai/reviews_and_filters)
