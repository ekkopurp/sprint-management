import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Request-time on the server (SUPABASE_* works here even when NEXT_PUBLIC_*
  // is not inlined into the client bundle under Turbopack).
  const supabaseUrl = getSupabaseUrl();
  const supabaseAnonKey = getSupabaseAnonKey();

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <SupabaseConfigProvider url={supabaseUrl} anonKey={supabaseAnonKey}>
          <SkipLink />
          {children}
        </SupabaseConfigProvider>
      </body>
    </html>
  );
}
