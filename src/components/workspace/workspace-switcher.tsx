"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { ROLE_LABELS } from "@/lib/rbac";
import type { WorkspaceListItem } from "@/types/app";

function currentSlug(pathname: string): string | null {
  const match = pathname.match(/^\/w\/([^/]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * Lists active workspaces only. Archived ones are tucked under a "Show archived"
 * disclosure and only offered to admins (who can restore them).
 */
export function WorkspaceSwitcher({
  workspaces,
  canCreateWorkspace = true,
}: {
  workspaces: WorkspaceListItem[];
  canCreateWorkspace?: boolean;
}) {
  const pathname = usePathname();
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const slug = currentSlug(pathname);

  const active = workspaces.filter((w) => !w.archived_at);
  const archived = workspaces.filter(
    (w) => w.archived_at && w.role === "admin",
  );
  const current = workspaces.find((w) => w.slug === slug);

  const close = () => detailsRef.current?.removeAttribute("open");

  return (
    <details ref={detailsRef} className="relative">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md border border-[var(--border)] bg-white px-3 py-1.5 text-sm text-[var(--ink)] hover:bg-[var(--surface-2)]">
        <span className="max-w-[12rem] truncate">
          {current ? current.name : "Switch workspace"}
        </span>
        {current?.archived_at ? (
          <span className="rounded bg-amber-100 px-1.5 text-xs text-amber-900">
            archived
          </span>
        ) : null}
        <span aria-hidden className="text-[var(--muted)]">
          ▾
        </span>
      </summary>
      <div className="absolute left-0 z-20 mt-2 w-72 rounded-lg border border-[var(--border)] bg-white p-2 shadow-lg">
        {active.length === 0 ? (
          <p className="px-2 py-1.5 text-sm text-[var(--muted)]">
            You are not in any active workspace yet.
          </p>
        ) : (
          <ul className="flex flex-col">
            {active.map((w) => (
              <li key={w.id}>
                <Link
                  href={`/w/${w.slug}`}
                  prefetch
                  onClick={close}
                  className={`flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-[var(--surface-2)] ${
                    w.slug === slug
                      ? "font-semibold text-[var(--accent)]"
                      : "text-[var(--ink)]"
                  }`}
                >
                  <span className="truncate">{w.name}</span>
                  <span className="text-xs text-[var(--muted)]">
                    {ROLE_LABELS[w.role]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {archived.length > 0 ? (
          <details className="mt-2 border-t border-[var(--border)] pt-2">
            <summary className="cursor-pointer px-2 py-1 text-xs text-[var(--muted)]">
              Show archived ({archived.length})
            </summary>
            <ul className="mt-1 flex flex-col">
              {archived.map((w) => (
                <li key={w.id}>
                  <Link
                    href={`/w/${w.slug}/settings/danger`}
                    onClick={close}
                    className="block truncate rounded-md px-2 py-1.5 text-sm text-[var(--muted)] hover:bg-[var(--surface-2)]"
                  >
                    {w.name}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        {canCreateWorkspace ? (
          <div className="mt-2 border-t border-[var(--border)] pt-2">
            <Link
              href="/onboarding"
              onClick={close}
              className="block rounded-md px-2 py-1.5 text-sm font-medium text-[var(--accent)] hover:bg-[var(--surface-2)]"
            >
              + Create workspace
            </Link>
          </div>
        ) : null}
      </div>
    </details>
  );
}
