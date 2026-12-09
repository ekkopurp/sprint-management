import { createBrowserClient } from "@supabase/ssr";
import { getBrowserSupabaseConfig } from "@/lib/supabase/browser-config";

/**
 * Browser Supabase client (anon / publishable key).
 * Uses request-time config from the root layout (globalThis / DOM dataset /
 * SupabaseConfigProvider), not Turbopack NEXT_PUBLIC inlining.
 */
export function createClient() {
  const { url, anonKey } = getBrowserSupabaseConfig();
  if (!url || !anonKey) {
    throw new Error(
      "Missing Supabase URL or anon key in the browser. The root layout should inject them at request time (connection() + data-supabase-* / __SPRINT_SUPABASE__). Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (or SUPABASE_URL / SUPABASE_ANON_KEY) in .env.local.",
    );
  }
  return createBrowserClient(url, anonKey);
}
