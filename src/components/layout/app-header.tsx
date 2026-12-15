import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { WorkspaceSwitcher } from "@/components/workspace/workspace-switcher";
import {
  currentUserCanCreateWorkspace,
  isCurrentUserSuperAdmin,
  listMyWorkspaces,
} from "@/lib/workspaces/data";

async function HeaderSwitcher() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const [workspaces, canCreateWorkspace] = await Promise.all([
    listMyWorkspaces(user.id),
    currentUserCanCreateWorkspace(),
  ]);
  return (
    <WorkspaceSwitcher
      workspaces={workspaces}
      canCreateWorkspace={canCreateWorkspace}
    />
  );
}

async function UserMenu() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const label =
    (user?.user_metadata?.display_name as string | undefined) ||
    user?.email ||
    "Signed in";

  return (
    <div className="flex items-center gap-3">
      <span className="hidden max-w-[16rem] truncate text-sm text-[var(--muted)] sm:inline">
        {label}
      </span>
      {(await isCurrentUserSuperAdmin()) ? (
        <Link
          href="/admin/users"
          className="text-sm text-[var(--muted)] hover:text-[var(--ink)] hover:underline"
        >
          Manage Users
        </Link>
      ) : null}
      <Link
        href="/account"
        className="text-sm text-[var(--muted)] hover:text-[var(--ink)] hover:underline"
      >
        Account
      </Link>
      <SignOutButton />
    </div>
  );
}

export function AppHeader() {
  return (
    <header className="border-b border-[var(--border)] bg-white">
      <div className="flex h-14 w-full items-center justify-between px-3 sm:px-4 lg:px-5">
        <div className="flex items-center gap-4">
          <Link
            href="/home"
            className="text-sm font-semibold tracking-tight text-[var(--ink)]"
          >
            Sprint Management
          </Link>
          <Suspense
            fallback={
              <div className="h-8 w-36 animate-pulse rounded-md bg-[var(--surface-2)]" />
            }
          >
            <HeaderSwitcher />
          </Suspense>
        </div>
        <Suspense
          fallback={
            <div className="h-8 w-24 animate-pulse rounded-md bg-[var(--surface-2)]" />
          }
        >
          <UserMenu />
        </Suspense>
      </div>
    </header>
  );
}
