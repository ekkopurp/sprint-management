import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseServiceRoleKey } from "@/lib/env";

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
export const ensureSuperAdminBootstrap = cache(async () => {
  const emails = bootstrapEmails();
  if (emails.length === 0 || !getSupabaseServiceRoleKey()) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const email = user?.email?.trim().toLowerCase();
  if (!user || !email || !emails.includes(email)) return;

  try {
    const admin = createAdminClient();
    await admin
      .from("profiles")
      .update({ is_super_admin: true })
      .eq("id", user.id)
      .eq("is_super_admin", false);
  } catch {
    // Missing service role or migration should not block sign-in.
  }
});
