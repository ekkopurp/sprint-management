"use client";

import { setRuntimeSupabaseConfig } from "@/lib/supabase/browser-config";

/**
 * Mirrors server-provided Supabase URL + anon/publishable key onto globalThis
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
  // Intentionally sync during render: login/signup click handlers must see
  // config before effects run. globalThis is the source of truth (not a module let).
  setRuntimeSupabaseConfig({ url, anonKey });
  return children;
}
