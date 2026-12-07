import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { BacklogSplitBoard } from "@/components/backlog/backlog-split-board";
import { PlanningPanel } from "@/components/backlog/planning-panel";
import { TicketFiltersForm } from "@/components/backlog/ticket-filters";
import { TicketForm } from "@/components/backlog/ticket-form";
import { TicketTable } from "@/components/backlog/ticket-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageLoading } from "@/components/ui/page-loading";
import { cardClass } from "@/components/ui/styles";
import { canEditTickets } from "@/lib/rbac";
import { ASSIGNEES_UNAVAILABLE_NOTICE } from "@/lib/tickets/assignees";
import {
  TICKET_LIST_LIMIT,
  listEpicOptions,
  listPlannedSprints,
  listPlanningTickets,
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

export async function generateMetadata({
  params,
}: {
  params: Promise<{ workspaceSlug: string }>;
}): Promise<Metadata> {
  const { workspaceSlug } = await params;
  const workspace = await getWorkspaceAccess(workspaceSlug);
  return {
    title: workspace ? `Backlog - ${workspace.name}` : "Backlog",
  };
}

export default function BacklogPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  return (
    <Suspense fallback={<PageLoading label="Loading backlog…" />}>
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

  const [members, sprints, plannedSprints, epics, tags] = await Promise.all([
    listWorkspaceMembers(workspace.id),
    listSprints(workspace.id),
    listPlannedSprints(workspace.id),
    listEpicOptions(workspace.id),
    listWorkspaceTags(workspace.id),
  ]);

  const canEdit = canEditTickets(workspace.role) && !workspace.archived_at;
  const basePath = `/w/${workspace.slug}/backlog`;
  const filtered = hasActiveFilters(filters);

  // Archived tickets keep the classic table; the split view is for open planning.
  if (filters.archived) {
    const { tickets, truncated, assigneesUnavailable } = await listTickets(
      workspace.id,
      filters,
    );
    const totalPoints = tickets.reduce((sum, t) => sum + (t.points ?? 0), 0);
    return (
      <main className="flex flex-col gap-6">
        <BacklogHeader workspaceName={workspace.name} />
        {assigneesUnavailable ? <AssigneesUnavailableNotice /> : null}
        <FiltersCard
          basePath={basePath}
          filters={filters}
          members={members}
          sprints={sprints}
          epics={epics}
          tags={tags}
        />
        <section aria-labelledby="tickets-heading" className="flex flex-col gap-3">
          <h2 id="tickets-heading" className="text-base font-medium text-[var(--ink)]">
            {tickets.length} archived {tickets.length === 1 ? "ticket" : "tickets"}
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
            <EmptyState>No archived tickets match these filters.</EmptyState>
          )}
        </section>
      </main>
    );
  }

  const { tickets, truncated, assigneesUnavailable } = await listPlanningTickets(
    workspace.id,
    filters,
    plannedSprints.map((s) => s.id),
  );

  return (
    <main className="flex flex-col gap-6">
      <BacklogHeader workspaceName={workspace.name} />
      {assigneesUnavailable ? <AssigneesUnavailableNotice /> : null}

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
                sprints={sprints.filter((s) => s.status === "planned" || s.status === "active")}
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
              New upcoming sprint
            </summary>
            <p className="mb-4 mt-2 text-sm text-[var(--muted)]">
              Creates a planned sprint on the right. Press <strong>Start</strong> when the team is
              ready — it moves to the{" "}
              <Link href={`/w/${workspace.slug}/board`} className="underline">
                Board
              </Link>
              . Active sprints and epics live under Board and{" "}
              <Link href={`/w/${workspace.slug}/epics`} className="underline">
                Epics
              </Link>
              .
            </p>
            <PlanningPanel workspaceSlug={workspace.slug} />
          </details>
        </section>
      ) : null}

      <FiltersCard
        basePath={basePath}
        filters={filters}
        members={members}
        sprints={sprints}
        epics={epics}
        tags={tags}
      />

      {truncated ? (
        <p role="status" className="text-sm text-amber-900">
          Showing the first {TICKET_LIST_LIMIT} tickets. Use the filters to narrow the list.
        </p>
      ) : null}

      {tickets.length === 0 && plannedSprints.length === 0 && !canEdit ? (
        <EmptyState>
          {filtered ? "No tickets match these filters." : "No tickets yet."}
        </EmptyState>
      ) : (
        <BacklogSplitBoard
          workspaceSlug={workspace.slug}
          tickets={tickets}
          plannedSprints={plannedSprints}
          members={members}
          tags={tags}
          canEdit={canEdit}
        />
      )}
    </main>
  );
}

function BacklogHeader({ workspaceName }: { workspaceName: string }) {
  return (
    <div>
      <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
        Backlog - {workspaceName}
      </h1>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Left: tickets not in a sprint. Right: upcoming (planned) sprints — newest created on top.
        Start a sprint to move it to the Board.
      </p>
    </div>
  );
}

function AssigneesUnavailableNotice() {
  return (
    <p
      role="status"
      className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950"
    >
      {ASSIGNEES_UNAVAILABLE_NOTICE}
    </p>
  );
}

function FiltersCard({
  basePath,
  filters,
  members,
  sprints,
  epics,
  tags,
}: {
  basePath: string;
  filters: ReturnType<typeof parseTicketFilters>;
  members: Awaited<ReturnType<typeof listWorkspaceMembers>>;
  sprints: Awaited<ReturnType<typeof listSprints>>;
  epics: Awaited<ReturnType<typeof listEpicOptions>>;
  tags: Awaited<ReturnType<typeof listWorkspaceTags>>;
}) {
  return (
    <section className={cardClass} aria-labelledby="filters-heading">
      <details>
        <summary
          id="filters-heading"
          className="cursor-pointer text-base font-medium text-[var(--ink)]"
        >
          Filter and sort
        </summary>
        <div className="mt-3">
          <TicketFiltersForm
            basePath={basePath}
            filters={filters}
            members={members}
            sprints={sprints}
            epics={epics}
            tags={tags}
          />
        </div>
      </details>
    </section>
  );
}
