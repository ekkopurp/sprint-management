import type { Metadata } from "next";
import { BacklogSplitDemo } from "@/components/backlog/backlog-split-demo";

export const metadata: Metadata = {
  title: "Backlog - Double the Donation",
};

/**
 * Public fixture preview of the Backlog split-screen (no auth / no Supabase).
 * Used for Try Live demos and recordings. Real data lives at /w/<slug>/backlog.
 */
export default function BacklogSplitDemoPage() {
  return (
    <main className="flex min-h-screen w-full flex-col gap-3 bg-[var(--surface)] px-3 py-4 sm:px-4 lg:px-5">
      <p className="text-sm font-medium text-[var(--accent)]">Sprint Management</p>
      <BacklogSplitDemo />
    </main>
  );
}
