import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { connection } from "next/server";
import { SkipLink } from "@/components/layout/skip-link";
import { SupabaseConfigProvider } from "@/components/supabase/supabase-config-provider";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/env";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Sprint Management",
  description: "Double the Donation — project & sprint management",
};

/**
 * Root layout must read env at request time. With Cache Components, a prerendered
 * static shell can otherwise bake empty SupabaseConfigProvider props when
 * NEXT_PUBLIC_* is not available during the shell pass — the browser then throws
 * "Missing Supabase URL or anon key" on Sign in.
 */
export const instant = false;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await connection();
  const supabaseUrl = getSupabaseUrl();
  const supabaseAnonKey = getSupabaseAnonKey();
  const bootstrap = JSON.stringify({
    url: supabaseUrl,
    anonKey: supabaseAnonKey,
  });

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      data-supabase-url={supabaseUrl}
      data-supabase-anon-key={supabaseAnonKey}
    >
      <head>
        {/* Runs before hydration / client modules; complements the provider. */}
        <script
          // Anon/publishable key is public by design (same as NEXT_PUBLIC_*).
          dangerouslySetInnerHTML={{
            __html: `globalThis.__SPRINT_SUPABASE__=${bootstrap};`,
          }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        <SupabaseConfigProvider url={supabaseUrl} anonKey={supabaseAnonKey}>
          <SkipLink />
          {children}
        </SupabaseConfigProvider>
      </body>
    </html>
  );
}
