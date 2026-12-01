import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { SprintForm } from "@/components/board/sprint-form";
import { SprintStatusBadge } from "@/components/board/sprint-status-badge";
import { cardClass } from "@/components/ui/styles";
import { percentDone } from "@/lib/board/columns";
import { listSprintRecords, sprintTotals } from "@/lib/board/data";
import { canEditTickets } from "@/lib/rbac";
import type { RawSearchParams } from "@/lib/tickets/filters";
import { getWorkspaceAccess, listWorkspaceStages } from "@/lib/workspaces/data";
import type { SprintRecord, SprintTotals } from "@/types/app";

export default function BoardIndexPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-[var(--muted)]">Loading sprints…</p>}>
      <BoardIndex params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const EMPTY_TOTALS: SprintTotals = { tickets: 0, points: 0, doneTickets: 0, donePoints: 0 };

async function BoardIndex({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { workspaceSlug } = await params;
  const { all } = await searchParams;
  const workspace = await getWorkspaceAccess(workspaceSlug);
  if (!workspace) notFound();

  const [stages, sprints] = await Promise.all([
    listWorkspaceStages(workspace.id),
    listSprintRecords(workspace.id),
  ]);

  const active = sprints.filter((s) => s.status === "active");
  if (!all && active.length === 1) {
    redirect(`/w/${workspace.slug}/board/${active[0].id}`);
  }

  const totals = await sprintTotals(workspace.id, stages);
  const canEdit = canEditTickets(workspace.role) && !workspace.archived_at;
  const groups: { title: string; items: SprintRecord[] }[] = [
    { title: "Active sprints", items: active },
    { title: "Planned sprints", items: sprints.filter((s) => s.status === "planned") },
    { title: "Completed sprints", items: sprints.filter((s) => s.status === "completed") },
  ];

  return (
    <main className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">Sprint board</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Pick a sprint to see its Kanban board. Several sprints can be active at the same time.
        </p>
      </div>

      {canEdit ? (
        <section className={cardClass} aria-labelledby="new-sprint-heading">
          <details open={sprints.length === 0}>
            <summary
              id="new-sprint-heading"
              className="cursor-pointer text-base font-medium text-[var(--ink)]"
            >
              New sprint
            </summary>
            <div className="mt-4">
              <SprintForm mode="create" workspaceSlug={workspace.slug} />
            </div>
          </details>
        </section>
      ) : (
        <p className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--muted)]">
          {workspace.archived_at
            ? "This workspace is archived, so sprints are read-only."
            : "You have view access: you can read every board and comment on tickets, but not change sprints."}
        </p>
      )}

      {sprints.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--border)] bg-white px-4 py-8 text-center text-sm text-[var(--muted)]">
          {canEdit ? "No sprints yet. Create the first one above." : "No sprints yet."}
        </p>
      ) : null}

      {groups.map((group) =>
        group.items.length ? (
          <section key={group.title} aria-label={group.title} className="flex flex-col gap-3">
            <h2 className="text-base font-medium text-[var(--ink)]">{group.title}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {group.items.map((sprint) => {
                const t = totals.get(sprint.id) ?? EMPTY_TOTALS;
                return (
                  <li key={sprint.id} className={cardClass}>
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/w/${workspace.slug}/board/${sprint.id}`}
                        className="text-base font-medium text-[var(--ink)] hover:underline"
                      >
                        {sprint.name}
                      </Link>
                      <SprintStatusBadge status={sprint.status} />
                    </div>
                    {sprint.goal ? (
                      <p className="mt-1 line-clamp-2 text-sm text-[var(--muted)]">{sprint.goal}</p>
                    ) : null}
                    <p className="mt-2 text-xs text-[var(--muted)]">
                      {formatRange(sprint.starts_on, sprint.ends_on)}
                    </p>
                    <p className="mt-2 text-sm text-[var(--ink)]">
                      {t.tickets} {t.tickets === 1 ? "ticket" : "tickets"}
                      {t.points ? ` · ${t.points} pts` : ""} · {percentDone(t)}% done
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null,
      )}
    </main>
  );
}

function formatRange(start: string | null, end: string | null): string {
  if (!start && !end) return "No dates set";
  return `${start ?? "?"} → ${end ?? "?"}`;
}
