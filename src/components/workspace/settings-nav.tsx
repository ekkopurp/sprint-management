"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function SettingsNav({
  slug,
  isAdmin,
}: {
  slug: string;
  isAdmin: boolean;
}) {
  const pathname = usePathname();
  const base = `/w/${slug}/settings`;
  const items = [
    { href: base, label: "General" },
    { href: `${base}/members`, label: "Members" },
    { href: `${base}/stages`, label: "Board stages" },
    { href: `${base}/sprint-groups`, label: "Sprint Groups" },
    ...(isAdmin ? [{ href: `${base}/danger`, label: "Archive" }] : []),
  ];

  return (
    <nav aria-label="Settings" className="flex gap-1 border-b border-[var(--border)]">
      {items.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch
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
