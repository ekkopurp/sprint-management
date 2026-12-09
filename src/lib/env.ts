/**
 * Env mapping: Cursor/Vercel secrets use SUPABASE_* without NEXT_PUBLIC_.
 * Browser clients need a public URL/anon key — prefer NEXT_PUBLIC_* when set,
 * otherwise fall back to SUPABASE_* (works for server).
 *
 * For Phase 1 browser auth (login/signup/sign-out), set both:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY
 * (same values as SUPABASE_URL / SUPABASE_ANON_KEY). See docs/phase-1-auth.md.
 *
 * Auth v1: email + password. Enable Email in Supabase Dashboard
 * (Authentication → Providers → Email). Google SSO is deferred.
 *
 * Phase 6: set CRON_SECRET on Vercel for /api/cron/expire-invites.
 * Full map: docs/env-and-hosting.md.
 */

/** Trim, strip wrapping quotes / CR from .env values; treat blank as missing. */
function readEnv(...names: string[]): string {
  for (const name of names) {
    const raw = process.env[name];
    if (typeof raw !== "string") continue;
    const trimmed = raw.trim().replace(/^['"]|['"]$/g, "").trim();
    if (trimmed) return trimmed;
  }
  return "";
}

export function getSupabaseUrl(): string {
  return readEnv("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL");
}

export function getSupabaseAnonKey(): string {
  // New Supabase "publishable" keys work here; legacy JWT anon keys still work.
  return readEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_ANON_KEY");
}

/** Server-only. Never import this into client components. */
export function getSupabaseServiceRoleKey(): string {
  return readEnv("SUPABASE_SERVICE_ROLE_KEY");
}
