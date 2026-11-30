import { Suspense } from "react";
import { notFound } from "next/navigation";
import { SettingsNav } from "@/components/workspace/settings-nav";
import { canAdmin } from "@/lib/rbac";
import { getWorkspaceAccess } from "@/lib/workspaces/data";

export default function SettingsLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ workspaceSlug: string }>;
}) {
  return (
    <div className="flex flex-col gap-6">
      <Suspense fallback={<div className="h-10" />}>
        <Nav params={params} />
      </Suspense>
      {children}
    </div>
  );
}

async function Nav({ params }: { params: Promise<{ workspaceSlug: string }> }) {
  const { workspaceSlug } = await params;
  const workspace = await getWorkspaceAccess(workspaceSlug);
  if (!workspace) notFound();

  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
        {workspace.name} · Settings
      </h1>
      <SettingsNav slug={workspace.slug} isAdmin={canAdmin(workspace.role)} />
    </div>
  );
}
