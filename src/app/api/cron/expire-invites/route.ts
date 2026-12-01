import { authorizeCronRequest } from "@/lib/cron/auth";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Marks pending invites past expires_at as expired.
 * Secured with CRON_SECRET (Vercel Cron sends Authorization: Bearer <CRON_SECRET>).
 * Also safe to call manually with the same header for a one-off sweep.
 */
async function expireInvites(request: Request): Promise<Response> {
  const auth = authorizeCronRequest(
    request.headers.get("authorization"),
    process.env.CRON_SECRET,
  );
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("expire_pending_invites");
    if (error) {
      return Response.json({ error: error.message }, { status: 500 });
    }
    const expired = typeof data === "number" ? data : Number(data ?? 0);
    return Response.json({ ok: true, expired });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Expire job failed.";
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return expireInvites(request);
}

export async function POST(request: Request) {
  return expireInvites(request);
}
