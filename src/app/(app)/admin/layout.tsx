import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PageLoading } from "@/components/ui/page-loading";
import { isCurrentUserSuperAdmin } from "@/lib/workspaces/data";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<PageLoading label="Loading admin…" />}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}

async function AdminGate({ children }: { children: React.ReactNode }) {
  if (!(await isCurrentUserSuperAdmin())) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
          Super Admin
        </h1>
        <p className="text-sm text-[var(--muted)]">
          Control every user and every workspace. Super Admins have full access
          to all workspaces, including ones they did not create. Manage Users
          lists every account, the workspaces each person can open, and the
          permission they have in each one.
        </p>
        <nav aria-label="Super Admin" className="flex gap-1 border-b border-[var(--border)]">
          <Link
            href="/admin/users"
            className="px-3 py-2 text-sm text-[var(--ink)] hover:underline"
          >
            Manage Users
          </Link>
          <Link
            href="/admin/workspaces"
            className="px-3 py-2 text-sm text-[var(--ink)] hover:underline"
          >
            Workspaces
          </Link>
        </nav>
      </div>
      {children}
    </div>
  );
}
