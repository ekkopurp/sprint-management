"use client";

import { ErrorPanel } from "@/components/ui/error-panel";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main id="main-content" className="flex flex-1 flex-col justify-center py-8">
      <ErrorPanel onRetry={reset} />
    </main>
  );
}
