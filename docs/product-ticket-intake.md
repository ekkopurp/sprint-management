# Product ticket intake

Plain-language guide for Erin.

## What you get

- Public page: `/intake`. Anyone can open it without signing in.
- New requests go to the chosen workspace’s unassigned backlog (no sprint, no assignee).
- Unreviewed intake tickets show an amber **Needs review** badge until a tech-team member edits, assigns, moves, archives, or marks them reviewed.
- While someone types a title or description, similar tickets are suggested from the backlog, sprint backlogs, and active sprints. The search compares those words with both the title and the description of existing tickets. A ticket already in an active sprint is marked **In progress**. Choosing an epic lists backlog tickets already in that epic. For an unassigned backlog ticket, the submitter can add context or upvote instead of creating a duplicate.
- Submitters are emailed when a ticket they follow moves into an active sprint, and when it reaches Done. Email sends only after `RESEND_API_KEY` and `INTAKE_FROM_EMAIL` are set. Until then, messages stay queued.

## Apply the database change

1. Open the Supabase project → **SQL Editor** → **New query**.
2. Paste the contents of `supabase/migrations/20261214160000_product_ticket_intake.sql`.
3. Click **Run**.
4. If the app still says intake is not ready, run:

```sql
NOTIFY pgrst, 'reload schema';
```

The script is safe to run more than once.

## Optional keys

Add these in `.env.local` and in Vercel if you want model refinement or real email delivery:

- `OPENAI_API_KEY` for Refine Ticket. Without it, the page still checks the six criteria and writes a structured draft. Clear sentences stay in place. New wording is marked as suggested copy. A section the draft cannot support asks for the missing detail instead of guessing from the title.
- `RESEND_API_KEY` and `INTAKE_FROM_EMAIL` for status emails.
