import type { Metadata } from "next";
import { SprintBoardDemo } from "@/components/board/sprint-board-demo";

export const metadata: Metadata = {
  title: "Sprint board - Double the Donation",
};

/**
 * Public fixture preview of the combined sprint board (no auth / no Supabase).
 * Real data lives at /w/<slug>/board.
 */
export default function SprintBoardDemoPage() {
  return <SprintBoardDemo />;
}
