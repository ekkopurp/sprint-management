import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SUPABASE_BROWSER_CONFIG_KEY,
  getBrowserSupabaseConfig,
  setRuntimeSupabaseConfig,
} from "@/lib/supabase/browser-config";

type GlobalWithConfig = typeof globalThis & {
  [SUPABASE_BROWSER_CONFIG_KEY]?: { url: string; anonKey: string };
  document?: {
    documentElement: { dataset: Record<string, string | undefined> };
  };
};

const g = globalThis as GlobalWithConfig;

afterEach(() => {
  delete g[SUPABASE_BROWSER_CONFIG_KEY];
  vi.unstubAllGlobals();
});

describe("getBrowserSupabaseConfig", () => {
  it("reads config from globalThis (survives Turbopack chunk splits)", () => {
    g[SUPABASE_BROWSER_CONFIG_KEY] = {
      url: "https://abcdefghijklmnopqrst.supabase.co",
      anonKey: "sb_publishable_abcdefghijklmnopqrstuvwxyz012345",
    };

    expect(getBrowserSupabaseConfig()).toEqual({
      url: "https://abcdefghijklmnopqrst.supabase.co",
      anonKey: "sb_publishable_abcdefghijklmnopqrstuvwxyz012345",
    });
  });

  it("setRuntimeSupabaseConfig writes globalThis, not a chunk-local let", () => {
    setRuntimeSupabaseConfig({
      url: "https://abcdefghijklmnopqrst.supabase.co",
      anonKey: "sb_publishable_abcdefghijklmnopqrstuvwxyz012345",
    });

    expect(g[SUPABASE_BROWSER_CONFIG_KEY]).toEqual({
      url: "https://abcdefghijklmnopqrst.supabase.co",
      anonKey: "sb_publishable_abcdefghijklmnopqrstuvwxyz012345",
    });
    expect(getBrowserSupabaseConfig().url).toContain("abcdefghijklmnopqrst");
  });

  it("falls back to data-supabase-* on <html> when globalThis is unset", () => {
    vi.stubGlobal("document", {
      documentElement: {
        dataset: {
          supabaseUrl: "https://from-dom.supabase.co",
          supabaseAnonKey: "sb_publishable_from_dom_key_0123456789abcdef",
        },
      },
    });

    expect(getBrowserSupabaseConfig()).toEqual({
      url: "https://from-dom.supabase.co",
      anonKey: "sb_publishable_from_dom_key_0123456789abcdef",
    });
  });

  it("ignores incomplete runtime config instead of caching blanks", () => {
    setRuntimeSupabaseConfig({ url: "", anonKey: "" });
    expect(g[SUPABASE_BROWSER_CONFIG_KEY]).toBeUndefined();

    vi.stubGlobal("document", {
      documentElement: {
        dataset: {
          supabaseUrl: "https://from-dom.supabase.co",
          supabaseAnonKey: "sb_publishable_dom",
        },
      },
    });

    expect(getBrowserSupabaseConfig().url).toBe("https://from-dom.supabase.co");
  });
});
