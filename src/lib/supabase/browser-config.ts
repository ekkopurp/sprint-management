import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/env";

export type BrowserSupabaseConfig = {
  url: string;
  anonKey: string;
};

/**
 * Request-time config passed from a Server Component via SupabaseConfigProvider.
 * Prefers this over build-time NEXT_PUBLIC inlining (unreliable under some Turbopack setups).
 */
let runtimeConfig: BrowserSupabaseConfig | null = null;

export function setRuntimeSupabaseConfig(config: BrowserSupabaseConfig): void {
  if (config.url && config.anonKey) {
    runtimeConfig = config;
  }
}

/** Runtime props first; then build-time / inlined NEXT_PUBLIC_* (or server SUPABASE_*). */
export function getBrowserSupabaseConfig(): BrowserSupabaseConfig {
  if (runtimeConfig?.url && runtimeConfig?.anonKey) {
    return runtimeConfig;
  }
  return {
    url: getSupabaseUrl(),
    anonKey: getSupabaseAnonKey(),
  };
}
