"use client";

import { ErrorPanel } from "@/components/ui/error-panel";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-full w-full flex-1 flex-col justify-center px-4 py-16"
    >
      <ErrorPanel onRetry={reset} />
    </main>
  );
}
