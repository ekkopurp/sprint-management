"use client";

import { setRuntimeSupabaseConfig } from "@/lib/supabase/browser-config";

/**
 * Injects Supabase URL + anon/publishable key from the server into the browser
 * so createClient() does not depend on Turbopack inlining NEXT_PUBLIC_*.
 */
export function SupabaseConfigProvider({
  url,
  anonKey,
  children,
}: {
  url: string;
  anonKey: string;
  children: React.ReactNode;
}) {
  // Sync during render so event handlers (login/signup/sign-out) see config immediately.
  setRuntimeSupabaseConfig({ url, anonKey });
  return children;
}
