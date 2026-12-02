"use client";

import { ErrorPanel } from "@/components/ui/error-panel";

export default function AuthError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main id="main-content" className="py-4">
      <ErrorPanel
        title="Sign-in problem"
        message="Something went wrong on this page. Try again, or go home and sign in from there."
        onRetry={reset}
        homeHref="/login"
      />
    </main>
  );
}
