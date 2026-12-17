import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/** Fields the app reads from the signed-in user. */
export type CurrentUser = {
  id: string;
  email?: string;
  user_metadata: Record<string, unknown>;
};

/**
 * Signed-in user for this request, or null.
 * Verifies the session JWT locally (getClaims) instead of calling the Auth
 * server on every page, click, and server action. Deduped per request.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (!error && data?.claims?.sub) {
    return userFromClaims(data.claims);
  }
  // No session: getClaims returns an empty result. Don't pay for getUser().
  if (!error) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    user_metadata: (user.user_metadata ?? {}) as Record<string, unknown>,
  };
});

function userFromClaims(claims: {
  sub?: string;
  email?: string;
  user_metadata?: unknown;
}): CurrentUser {
  const metadata =
    claims.user_metadata && typeof claims.user_metadata === "object"
      ? (claims.user_metadata as Record<string, unknown>)
      : {};
  return {
    id: claims.sub ?? "",
    email: typeof claims.email === "string" ? claims.email : undefined,
    user_metadata: metadata,
  };
}
