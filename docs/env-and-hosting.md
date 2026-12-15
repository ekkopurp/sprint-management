# Env & hosting — one Vercel + one Supabase

Internal v1 uses **one** Vercel project and **one** Supabase project (no separate staging). Auth is still **email + password**. Google SSO is deferred.

## Secrets (never commit real values)

| Name | Where it comes from | Used by |
|------|---------------------|---------|
| `SUPABASE_URL` | Supabase → Project Settings → API → Project URL | Server |
| `SUPABASE_ANON_KEY` | API → `anon` `public` | Server (fallback) |
| `SUPABASE_SERVICE_ROLE_KEY` | API → `service_role` (**server only**) | Cron expire-invites, rare admin RPCs |
| `NEXT_PUBLIC_SUPABASE_URL` | Same as `SUPABASE_URL` | Browser login/signup |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Same as `SUPABASE_ANON_KEY` | Browser login/signup |
| `NEXT_PUBLIC_SITE_URL` | Your app URL (`http://localhost:3000` or the Vercel URL) | Invite links / auth redirects |
| `CRON_SECRET` | Long random string you generate | `/api/cron/expire-invites` (Vercel Cron) |
| `SUPER_ADMIN_EMAILS` | Comma-separated account emails | Grants Super Admin on sign-in (needs the service role key) |
| `OPENAI_API_KEY` | OpenAI API key (optional) | Refine Ticket on `/intake`. Without it, the built-in checker runs |
| `OPENAI_MODEL` | Model name (optional) | Defaults to `gpt-4o-mini` |
| `RESEND_API_KEY` | Resend API key (optional) | Status emails when a subscribed ticket enters an active sprint or reaches Done |
| `INTAKE_FROM_EMAIL` | Verified sender address (optional) | From address for those status emails |

Copy `.env.example` to `.env.local` for local runs. Put the same names in the **Vercel** project env (Production). Cursor Cloud Agents can use the non-`NEXT_PUBLIC_` names; the browser still needs the `NEXT_PUBLIC_*` pair on Vercel.

## Supabase Auth URL settings

In Supabase → **Authentication → URL Configuration**:

- **Site URL:** `http://localhost:3000` locally, or your Vercel URL in production.
- **Redirect URLs:** `http://localhost:3000/**` and `https://YOUR_VERCEL_HOST/**` (and `/auth/callback` if you list paths one by one).

Email provider: **Authentication → Providers → Email** enabled.

## Vercel

1. Import the GitHub repo into one Vercel project.
2. Set the env vars above.
3. Deploy from `main` (or from a PR preview).
4. After Phase 6 is live, Vercel Cron calls `GET /api/cron/expire-invites` daily at 08:00 UTC with `Authorization: Bearer <CRON_SECRET>` (see `vercel.json`).

## Migrations

Apply every file in `supabase/migrations/` in order (Phase 0 → 2 → 3 → 4 → 5 → 6), either:

```bash
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

or paste each file into the Supabase **SQL Editor** (oldest first). Phase docs explain the ZIP / `pbcopy` steps for Erin.

## Invite expiry cron

- SQL function: `expire_pending_invites()` (service role only).
- App route: `/api/cron/expire-invites` (requires `CRON_SECRET`).
- Until the cron runs, the app still treats past-due pending invites as expired when accepting (Phase 2 behaviour). The job writes `status = expired` so the members list stays tidy.

Manual one-off (from a machine that has the secret and the deployed URL):

```bash
curl -sS -H "Authorization: Bearer $CRON_SECRET" "https://YOUR_VERCEL_HOST/api/cron/expire-invites"
```

Or in the Supabase SQL Editor as a privileged role: `select public.expire_pending_invites();`
