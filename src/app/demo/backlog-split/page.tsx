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
    <main className="flex min-h-screen w-full flex-col gap-6 bg-[var(--surface)] px-3 py-6 sm:px-4 lg:px-5">
      <div>
        <p className="text-sm font-medium text-[var(--accent)]">Sprint Management</p>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
          Backlog - Double the Donation
        </h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Left: tickets not in a sprint. Right: upcoming (planned) sprints — newest created on
          top. Start a sprint to move it to the Board.
        </p>
      </div>
      <BacklogSplitDemo />
    </main>
  );
}
