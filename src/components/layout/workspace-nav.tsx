"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function WorkspaceNav({ slug }: { slug: string }) {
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
    <nav aria-label="Workspace" className="flex gap-1 border-b border-[var(--border)]">
      {items.map((item) => {
        const active = item.match(pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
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
  );
}
