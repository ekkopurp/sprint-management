import type { ReactNode } from "react";

/** Dashed empty-list panel used on backlog, board, epics, and similar lists. */
export function EmptyState({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      role="status"
      className={`rounded-lg border border-dashed border-[var(--border)] bg-white px-4 py-8 text-center text-sm text-[var(--muted)] ${className}`}
    >
      {children}
    </p>
  );
}
