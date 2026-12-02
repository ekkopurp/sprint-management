/** Shared auth check for Vercel Cron / manual expire-invites sweeps. */
export function authorizeCronRequest(
  authorizationHeader: string | null,
  cronSecret: string | undefined,
): { ok: true } | { ok: false; status: 401 | 503; error: string } {
  if (!cronSecret) {
    return {
      ok: false,
      status: 503,
      error: "CRON_SECRET is not configured.",
    };
  }
  if (authorizationHeader !== `Bearer ${cronSecret}`) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  return { ok: true };
}
