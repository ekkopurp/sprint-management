"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  WorkspaceCreateMenu,
  type WorkspaceCreateProps,
} from "@/components/layout/workspace-create-menu";

export function WorkspaceNav({
  slug,
  canCreate = false,
  canInvite = false,
  createProps,
}: {
  slug: string;
  canCreate?: boolean;
  canInvite?: boolean;
  createProps?: WorkspaceCreateProps;
}) {
  const pathname = usePathname();
  const base = `/w/${slug}`;
  const items = [
    { href: base, label: "Overview", match: (p: string) => p === base },
    {
      href: `${base}/board`,
      label: "Board",
      match: (p: string) => p.startsWith(`${base}/board`),
    },
    {
      href: `${base}/backlog`,
      label: "Backlog",
      match: (p: string) => p.startsWith(`${base}/backlog`),
    },
    {
      href: `${base}/epics`,
      label: "Epics",
      match: (p: string) => p.startsWith(`${base}/epics`),
    },
    {
      href: `${base}/settings`,
      label: "Settings",
      match: (p: string) => p.startsWith(`${base}/settings`),
    },
  ];

  return (
    <div className="flex items-end gap-2 border-b border-[var(--border)]">
      <nav
        aria-label="Workspace"
        className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((item) => {
          const active = item.match(pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch
              aria-current={active ? "page" : undefined}
              className={`-mb-px shrink-0 border-b-2 px-3 py-2 text-sm whitespace-nowrap ${
                active
                  ? "border-[var(--accent)] font-medium text-[var(--ink)]"
                  : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
      {canCreate && createProps ? (
        <div className="shrink-0 pb-1.5">
          <WorkspaceCreateMenu
            workspaceSlug={slug}
            canCreate={canCreate}
            canInvite={canInvite}
            createProps={createProps}
          />
        </div>
      ) : null}
    </div>
  );
}
