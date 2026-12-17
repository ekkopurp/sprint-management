import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServiceRoleKey } from "@/lib/env";
import { getCurrentUser } from "@/lib/supabase/session";

/** Avoid a service-role write on every page after the first grant attempt. */
const bootstrappedUserIds = new Set<string>();

function bootstrapEmails(): string[] {
  const raw = process.env.SUPER_ADMIN_EMAILS ?? "";
  return raw
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Grants Super Admin to the signed-in user when their email is listed in
 * SUPER_ADMIN_EMAILS. Does not revoke access granted from the Admin screens.
 */
/** True when this user is listed in SUPER_ADMIN_EMAILS and the grant was attempted. */
export const ensureSuperAdminBootstrap = cache(async (): Promise<boolean> => {
  const emails = bootstrapEmails();
  if (emails.length === 0 || !getSupabaseServiceRoleKey()) return false;

  const user = await getCurrentUser();
  const email = user?.email?.trim().toLowerCase();
  if (!user || !email || !emails.includes(email)) return false;
  if (bootstrappedUserIds.has(user.id)) return true;
  bootstrappedUserIds.add(user.id);

  try {
    const admin = createAdminClient();
    await admin
      .from("profiles")
      .update({ is_super_admin: true })
      .eq("id", user.id)
      .eq("is_super_admin", false);
    return true;
  } catch {
    // Missing service role or migration should not block sign-in.
    return false;
  }
});
