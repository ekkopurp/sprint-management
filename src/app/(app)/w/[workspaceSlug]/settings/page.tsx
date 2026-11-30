import { Suspense } from "react";
import { notFound } from "next/navigation";
import { cardClass } from "@/components/ui/styles";
import { RenameWorkspaceForm } from "@/components/workspace/rename-form";
import { canAdmin } from "@/lib/rbac";
import { getWorkspaceAccess } from "@/lib/workspaces/data";

export default function GeneralSettingsPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <General params={params} />
    </Suspense>
  );
}

async function General({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  const workspace = await getWorkspaceAccess(workspaceSlug);
  if (!workspace) notFound();

  return (
    <section className={`${cardClass} max-w-xl`}>
      <h2 className="mb-4 text-base font-medium text-[var(--ink)]">General</h2>
      <RenameWorkspaceForm
        workspaceSlug={workspace.slug}
        name={workspace.name}
        canEdit={canAdmin(workspace.role)}
      />
      <p className="mt-4 text-xs text-[var(--muted)]">
        Web address: /w/{workspace.slug}
      </p>
    </section>
  );
}
