import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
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
 * Root layout stays a static shell. Supabase URL and anon key are still read at
 * request time (so a prerender cannot bake empty config), but that read sits
 * inside Suspense. Awaiting it on the layout itself blocked every click until
 * the whole server render finished.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <Suspense fallback={null}>
          <RuntimeShell>{children}</RuntimeShell>
        </Suspense>
      </body>
    </html>
  );
}

async function RuntimeShell({ children }: { children: React.ReactNode }) {
  await connection();
  const supabaseUrl = getSupabaseUrl();
  const supabaseAnonKey = getSupabaseAnonKey();
  const bootstrap = JSON.stringify({
    url: supabaseUrl,
    anonKey: supabaseAnonKey,
  });

  return (
    <>
      <script
        // Anon/publishable key is public by design (same as NEXT_PUBLIC_*).
        dangerouslySetInnerHTML={{
          __html: `globalThis.__SPRINT_SUPABASE__=${bootstrap};`,
        }}
      />
      <SupabaseConfigProvider url={supabaseUrl} anonKey={supabaseAnonKey}>
        <SkipLink />
        {children}
      </SupabaseConfigProvider>
    </>
  );
}
