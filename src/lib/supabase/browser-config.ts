import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/env";

export type BrowserSupabaseConfig = {
  url: string;
  anonKey: string;
};

/** Shared across every Turbopack chunk — module-level `let` is not. */
export const SUPABASE_BROWSER_CONFIG_KEY = "__SPRINT_SUPABASE__" as const;

type GlobalWithConfig = typeof globalThis & {
  [SUPABASE_BROWSER_CONFIG_KEY]?: BrowserSupabaseConfig;
};

function isComplete(
  config: BrowserSupabaseConfig | null | undefined,
): config is BrowserSupabaseConfig {
  return Boolean(config?.url && config?.anonKey);
}

function readGlobalConfig(): BrowserSupabaseConfig | null {
  const config = (globalThis as GlobalWithConfig)[SUPABASE_BROWSER_CONFIG_KEY];
  return isComplete(config) ? config : null;
}

/** DOM fallback when a chunk misses the module singleton / provider side effect. */
function readDomConfig(): BrowserSupabaseConfig | null {
  if (typeof document === "undefined") return null;
  const { supabaseUrl: url, supabaseAnonKey: anonKey } =
    document.documentElement.dataset;
  if (url && anonKey) return { url, anonKey };
  return null;
}

/**
 * Persist URL + anon/publishable key for browser createClient().
 * Always writes `globalThis` so Turbopack chunk splits cannot desync setters/getters.
 */
export function setRuntimeSupabaseConfig(config: BrowserSupabaseConfig): void {
  if (!isComplete(config)) return;
  (globalThis as GlobalWithConfig)[SUPABASE_BROWSER_CONFIG_KEY] = {
    url: config.url,
    anonKey: config.anonKey,
  };
}

/**
 * Prefer request-injected global / DOM config over build-time NEXT_PUBLIC inlining
 * (Turbopack often leaves process.env.NEXT_PUBLIC_* empty in the browser).
 */
export function getBrowserSupabaseConfig(): BrowserSupabaseConfig {
  const injected = readGlobalConfig() ?? readDomConfig();
  if (injected) return injected;
  return {
    url: getSupabaseUrl(),
    anonKey: getSupabaseAnonKey(),
  };
}
