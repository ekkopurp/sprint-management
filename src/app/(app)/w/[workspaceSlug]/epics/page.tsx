import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { EpicForm } from "@/components/epics/epic-form";
import { EpicProgressBar } from "@/components/epics/epic-progress-bar";
import { cardClass } from "@/components/ui/styles";
import { countEpics, epicTotals, listEpicRecords } from "@/lib/epics/data";
import { EMPTY_EPIC_TOTALS, isEpicOverdue } from "@/lib/epics/rules";
import { memberLabel } from "@/lib/format";
import { canEditTickets } from "@/lib/rbac";
import type { RawSearchParams } from "@/lib/tickets/filters";
import { getWorkspaceAccess, listWorkspaceMembers } from "@/lib/workspaces/data";

export default function EpicsPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-[var(--muted)]">Loading epics…</p>}>
      <Epics params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Epics({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { workspaceSlug } = await params;
  const { archived: archivedParam } = await searchParams;
  const showArchived = (Array.isArray(archivedParam) ? archivedParam[0] : archivedParam) === "1";

  const workspace = await getWorkspaceAccess(workspaceSlug);
  if (!workspace) notFound();

  const [epics, totals, counts, members] = await Promise.all([
    listEpicRecords(workspace.id, showArchived),
    epicTotals(workspace.id),
    countEpics(workspace.id),
    listWorkspaceMembers(workspace.id),
  ]);

  const canEdit = canEditTickets(workspace.role) && !workspace.archived_at;
  const base = `/w/${workspace.slug}/epics`;
  const ownerName = new Map(members.map((m) => [m.user_id, memberLabel(m)]));

  return (
    <main className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">Epics</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          An epic groups related tickets, across sprints and the backlog. A ticket belongs to at
          most one epic. Progress counts tickets that sit in a finished stage.
        </p>
      </div>

      {canEdit ? (
        <section className={cardClass} aria-labelledby="new-epic-heading">
          <details open={counts.open === 0 && !showArchived}>
            <summary
              id="new-epic-heading"
              className="cursor-pointer text-base font-medium text-[var(--ink)]"
            >
              New epic
            </summary>
            <div className="mt-4">
              <EpicForm mode="create" workspaceSlug={workspace.slug} members={members} />
            </div>
          </details>
        </section>
      ) : (
        <p className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--muted)]">
          {workspace.archived_at
            ? "This workspace is archived, so epics are read-only."
            : "You have view access: you can read epics and comment on tickets, but not change epics."}
        </p>
      )}

      <nav aria-label="Epic list" className="flex gap-1 border-b border-[var(--border)]">
        {[
          { href: base, label: `Open (${counts.open})`, active: !showArchived },
          { href: `${base}?archived=1`, label: `Archived (${counts.archived})`, active: showArchived },
        ].map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={tab.active ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${
              tab.active
                ? "border-[var(--accent)] font-medium text-[var(--ink)]"
                : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {epics.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--border)] bg-white px-4 py-8 text-center text-sm text-[var(--muted)]">
          {showArchived
            ? "No archived epics."
            : canEdit
              ? "No epics yet. Create the first one above."
              : "No epics yet."}
        </p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {epics.map((epic) => {
            const t = totals.get(epic.id) ?? EMPTY_EPIC_TOTALS;
            const overdue = !epic.archived_at && isEpicOverdue(epic.target_date, t);
            return (
              <li
                key={epic.id}
                className={`${cardClass} border-l-4`}
                style={{ borderLeftColor: epic.color || "var(--border)" }}
              >
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`${base}/${epic.id}`}
                    className="text-base font-medium text-[var(--ink)] hover:underline"
                  >
                    {epic.title}
                  </Link>
                  {overdue ? (
                    <span className="shrink-0 rounded-full border border-red-300 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-800">
                      Past target date
                    </span>
                  ) : null}
                </div>
                {epic.description ? (
                  <p className="mt-1 line-clamp-2 text-sm text-[var(--muted)]">{epic.description}</p>
                ) : null}
                <p className="mt-2 text-xs text-[var(--muted)]">
                  Owner:{" "}
                  {epic.owner_id ? (ownerName.get(epic.owner_id) ?? "former member") : "none"} ·
                  Target: {epic.target_date ?? "none"}
                </p>
                <div className="mt-3">
                  <EpicProgressBar totals={t} color={epic.color} label={`${epic.title} progress`} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
