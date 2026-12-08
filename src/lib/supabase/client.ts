import { createBrowserClient } from "@supabase/ssr";
import { getBrowserSupabaseConfig } from "@/lib/supabase/browser-config";

/**
 * Browser Supabase client (anon / publishable key).
 * Prefers request-time config from SupabaseConfigProvider; falls back to
 * build-time NEXT_PUBLIC_* inlining when the provider has not set values.
 */
export function createClient() {
  const { url, anonKey } = getBrowserSupabaseConfig();
  if (!url || !anonKey) {
    throw new Error(
      "Missing Supabase URL or anon key in the browser. The root layout should pass them via SupabaseConfigProvider (server reads NEXT_PUBLIC_* or SUPABASE_*). If you only set server secrets, also set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY, or ensure the provider wraps the app.",
    );
  }
  return createBrowserClient(url, anonKey);
}
