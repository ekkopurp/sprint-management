/** Shared Suspense / route loading fallback. */
export function PageLoading({ label = "Loading…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex flex-col gap-3 py-2"
    >
      <p className="text-sm text-[var(--muted)]">{label}</p>
      <div className="flex flex-col gap-2" aria-hidden>
        <div className="h-4 w-48 animate-pulse rounded bg-[var(--surface-2)]" />
        <div className="h-24 w-full animate-pulse rounded-lg bg-[var(--surface-2)]" />
        <div className="h-24 w-full animate-pulse rounded-lg bg-[var(--surface-2)]" />
      </div>
    </div>
  );
}
