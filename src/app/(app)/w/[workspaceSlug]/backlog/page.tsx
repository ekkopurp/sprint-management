import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PlanningPanel } from "@/components/backlog/planning-panel";
import { TicketFiltersForm } from "@/components/backlog/ticket-filters";
import { TicketForm } from "@/components/backlog/ticket-form";
import { TicketTable } from "@/components/backlog/ticket-table";
import { cardClass } from "@/components/ui/styles";
import { canEditTickets } from "@/lib/rbac";
import {
  TICKET_LIST_LIMIT,
  listEpicOptions,
  listSprints,
  listTickets,
  listWorkspaceTags,
} from "@/lib/tickets/data";
import {
  hasActiveFilters,
  parseTicketFilters,
  type RawSearchParams,
} from "@/lib/tickets/filters";
import { getWorkspaceAccess, listWorkspaceMembers } from "@/lib/workspaces/data";

export default function BacklogPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-[var(--muted)]">Loading backlog…</p>}>
      <Backlog params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Backlog({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { workspaceSlug } = await params;
  const filters = parseTicketFilters(await searchParams);
  const workspace = await getWorkspaceAccess(workspaceSlug);
  if (!workspace) notFound();

  const [members, sprints, epics, tags, { tickets, truncated }] = await Promise.all([
    listWorkspaceMembers(workspace.id),
    listSprints(workspace.id),
    listEpicOptions(workspace.id),
    listWorkspaceTags(workspace.id),
    listTickets(workspace.id, filters),
  ]);

  const canEdit = canEditTickets(workspace.role) && !workspace.archived_at;
  const basePath = `/w/${workspace.slug}/backlog`;
  const filtered = hasActiveFilters(filters);
  const totalPoints = tickets.reduce((sum, t) => sum + (t.points ?? 0), 0);

  return (
    <main className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">Backlog</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          {filters.archived ? "Archived tickets" : "All open tickets"}, in a sprint or not.
          Tickets you put in a sprint will appear on that sprint&apos;s board.
        </p>
      </div>

      {canEdit ? (
        <section className={cardClass} aria-labelledby="new-ticket-heading">
          <details open>
            <summary
              id="new-ticket-heading"
              className="cursor-pointer text-base font-medium text-[var(--ink)]"
            >
              New ticket
            </summary>
            <div className="mt-4">
              <TicketForm
                mode="create"
                workspaceSlug={workspace.slug}
                members={members}
                sprints={sprints}
                epics={epics}
              />
            </div>
          </details>
        </section>
      ) : (
        <p className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--muted)]">
          {workspace.archived_at
            ? "This workspace is archived, so the backlog is read-only."
            : "You have view access: you can read tickets and comment on them, but not change them."}
        </p>
      )}

      {canEdit ? (
        <section className={cardClass} aria-labelledby="planning-heading">
          <details>
            <summary
              id="planning-heading"
              className="cursor-pointer text-base font-medium text-[var(--ink)]"
            >
              Quick sprint
            </summary>
            <p className="mb-4 mt-2 text-sm text-[var(--muted)]">
              A quick way to create a sprint so you can assign tickets to it. Sprints have their
              own page under Board, and epics live under{" "}
              <Link href={`/w/${workspace.slug}/epics`} className="underline">
                Epics
              </Link>
              .
            </p>
            <PlanningPanel workspaceSlug={workspace.slug} />
          </details>
        </section>
      ) : null}

      <section className={cardClass} aria-labelledby="filters-heading">
        <h2 id="filters-heading" className="mb-3 text-base font-medium text-[var(--ink)]">
          Filter and sort
        </h2>
        <TicketFiltersForm
          basePath={basePath}
          filters={filters}
          members={members}
          sprints={sprints}
          epics={epics}
          tags={tags}
        />
      </section>

      <section aria-labelledby="tickets-heading" className="flex flex-col gap-3">
        <h2 id="tickets-heading" className="text-base font-medium text-[var(--ink)]">
          {tickets.length} {tickets.length === 1 ? "ticket" : "tickets"}
          {totalPoints ? (
            <span className="font-normal text-[var(--muted)]"> · {totalPoints} points</span>
          ) : null}
        </h2>
        {truncated ? (
          <p role="status" className="text-sm text-amber-900">
            Showing the first {TICKET_LIST_LIMIT} tickets. Use the filters to narrow the list.
          </p>
        ) : null}
        {tickets.length ? (
          <TicketTable
            workspaceSlug={workspace.slug}
            tickets={tickets}
            members={members}
            sprints={sprints}
            epics={epics}
            tags={tags}
            canEdit={canEdit}
          />
        ) : (
          <p className="rounded-lg border border-dashed border-[var(--border)] bg-white px-4 py-8 text-center text-sm text-[var(--muted)]">
            {filtered
              ? "No tickets match these filters."
              : canEdit
                ? "No tickets yet. Create the first one above."
                : "No tickets yet."}
          </p>
        )}
      </section>
    </main>
  );
}
