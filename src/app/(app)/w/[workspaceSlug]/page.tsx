import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { cardClass } from "@/components/ui/styles";
import { ROLE_LABELS, canAdmin, canEditTickets } from "@/lib/rbac";
import { getWorkspaceAccess, listWorkspaceStages } from "@/lib/workspaces/data";
import { describeRole } from "@/lib/workspaces/invites";
import { PageLoading } from "@/components/ui/page-loading";

export default function WorkspaceOverviewPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  return (
    <Suspense fallback={<PageLoading label="Loading workspace…" />}>
      <Overview params={params} />
    </Suspense>
  );
}

async function Overview({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}) {
  const { workspaceSlug } = await params;
  const workspace = await getWorkspaceAccess(workspaceSlug);
  if (!workspace) notFound();
  const stages = await listWorkspaceStages(workspace.id);

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
            {workspace.name}
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Your role: <strong>{ROLE_LABELS[workspace.role]}</strong> —{" "}
            {describeRole(workspace.role)}
          </p>
        </div>
        <Link
          href={`/w/${workspace.slug}/settings/members`}
          className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-2)]"
        >
          {canAdmin(workspace.role) ? "Manage members" : "View members"}
        </Link>
      </div>

      <section className={cardClass} aria-labelledby="stages-heading">
        <h2 id="stages-heading" className="text-base font-medium text-[var(--ink)]">
          Board stages
        </h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Every sprint board uses these columns. Only stages marked finished (<strong>Done</strong>{" "}
          by default) count as done.{" "}
          <Link href={`/w/${workspace.slug}/settings/stages`} className="underline">
            {canAdmin(workspace.role) ? "Customize stages" : "View stage settings"}
          </Link>
        </p>
        <ol className="mt-4 flex flex-wrap gap-2">
          {stages.map((stage) => (
            <li
              key={stage.id}
              className={`rounded-full border px-3 py-1 text-sm ${
                stage.is_done
                  ? "border-teal-300 bg-teal-50 text-teal-900"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)]"
              }`}
            >
              {stage.position}. {stage.name}
              {stage.is_done ? " ✓" : ""}
            </li>
          ))}
        </ol>
      </section>

      <p className="text-sm text-[var(--muted)]">
        {canEditTickets(workspace.role)
          ? "Plan your work in the Backlog, then run it on the Board."
          : "You have read-only access to tickets. You can read the Board and Backlog and comment on tickets."}
      </p>
    </main>
  );
}
