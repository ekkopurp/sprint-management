import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/env";

/**
 * Browser Supabase client (anon / publishable key).
 * Next only inlines NEXT_PUBLIC_* into the client bundle — server-only SUPABASE_*
 * fallbacks in env.ts do not help here if the public pair is missing or blank.
 */
export function createClient() {
  const url = getSupabaseUrl();
  const key = getSupabaseAnonKey();
  if (!url || !key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY in the browser bundle. Set both in .env.local (same values as SUPABASE_URL / SUPABASE_ANON_KEY; publishable keys are fine) and restart `npm run dev`.",
    );
  }
  return createBrowserClient(url, key);
}
