# Product ticket intake

Plain-language guide for Erin.

## What you get

- Public page: `/intake`. Anyone can open it without signing in.
- New requests go to the chosen workspace’s unassigned backlog (no sprint, no assignee).
- Unreviewed intake tickets show an amber **Needs review** badge until a tech-team member edits, assigns, moves, archives, or marks them reviewed.
- Similar unassigned tickets appear while someone types. They can add context or upvote instead of creating a duplicate.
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

- `OPENAI_API_KEY` for Refine Ticket. Without it, the page still checks the six criteria and offers a structured draft.
- `RESEND_API_KEY` and `INTAKE_FROM_EMAIL` for status emails.
