import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { BacklogSplitBoard } from "@/components/backlog/backlog-split-board";
import { TicketModalProvider } from "@/components/backlog/ticket-modal";
import { CompactFilters } from "@/components/backlog/compact-filters";
import { SprintGroupFilterBar } from "@/components/sprint-groups/sprint-group-filter";
import { TicketTable } from "@/components/backlog/ticket-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageLoading } from "@/components/ui/page-loading";
import { canEditTickets } from "@/lib/rbac";
import { ASSIGNEES_UNAVAILABLE_NOTICE } from "@/lib/tickets/assignees";
import { listWorkspaceSprintGroups } from "@/lib/sprint-groups/data";
import { SPRINT_GROUPS_UNAVAILABLE_NOTICE } from "@/lib/sprint-groups/rules";
import { TAGS_UNAVAILABLE_NOTICE } from "@/lib/tickets/tags";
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
  ticketListQuery,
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

  const [members, sprints, plannedSprints, epics, tagResult, groupResult] = await Promise.all([
    listWorkspaceMembers(workspace.id),
    listSprints(workspace.id),
    listPlannedSprints(workspace.id),
    listEpicOptions(workspace.id),
    listWorkspaceTags(workspace.id),
    listWorkspaceSprintGroups(workspace.id),
  ]);
  const tags = tagResult.tags;
  const sprintGroups = groupResult.groups;

  const canEdit = canEditTickets(workspace.role) && !workspace.archived_at;
  const basePath = `/w/${workspace.slug}/backlog`;
  const filtered = hasActiveFilters(filters);

  // Archived tickets keep the classic table; the split view is for open planning.
  if (filters.archived) {
    const { tickets, truncated, assigneesUnavailable, tagsUnavailable, groupsUnavailable } =
      await listTickets(
      workspace.id,
      filters,
    );
    const totalPoints = tickets.reduce((sum, t) => sum + (t.points ?? 0), 0);
    return (
      <TicketModalProvider
        workspaceSlug={workspace.slug}
        members={members}
        sprints={sprints}
        epics={epics}
        tags={tags}
        tagsUnavailable={tagResult.unavailable}
        sprintGroups={sprintGroups}
        sprintGroupsUnavailable={groupResult.unavailable}
        canEdit={canEdit}
      >
      <main className="flex flex-col gap-3">
        <BacklogHeader workspaceName={workspace.name} canEdit={canEdit} archived />
        {assigneesUnavailable ? <AssigneesUnavailableNotice /> : null}
        {tagsUnavailable || tagResult.unavailable ? <TagsUnavailableNotice /> : null}
        {groupsUnavailable || groupResult.unavailable ? <GroupsUnavailableNotice /> : null}
        <SprintGroupFilterBar
          groups={sprintGroups}
          current={filters.group}
          hrefFor={(group) => `${basePath}${ticketListQuery(filters, group)}`}
        />
        <CompactFilters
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
              sprintGroups={sprintGroups}
              canEdit={canEdit}
            />
          ) : (
            <EmptyState>No archived tickets match these filters.</EmptyState>
          )}
        </section>
      </main>
      </TicketModalProvider>
    );
  }

  const { tickets, truncated, assigneesUnavailable, tagsUnavailable, groupsUnavailable } =
    await listPlanningTickets(
    workspace.id,
    filters,
    plannedSprints.map((s) => s.id),
  );

  return (
    <TicketModalProvider
      workspaceSlug={workspace.slug}
      members={members}
      sprints={sprints}
      epics={epics}
      tags={tags}
      tagsUnavailable={tagResult.unavailable}
      sprintGroups={sprintGroups}
      sprintGroupsUnavailable={groupResult.unavailable}
      canEdit={canEdit}
    >
    <main className="flex flex-col gap-3">
      <BacklogHeader workspaceName={workspace.name} canEdit={canEdit} />
      {assigneesUnavailable ? <AssigneesUnavailableNotice /> : null}
      {tagsUnavailable || tagResult.unavailable ? <TagsUnavailableNotice /> : null}
      {groupsUnavailable || groupResult.unavailable ? <GroupsUnavailableNotice /> : null}

      {!canEdit ? (
        <p className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm text-[var(--muted)]">
          {workspace.archived_at
            ? "This workspace is archived, so the backlog is read-only."
            : "You have view access: you can read tickets and comment on them, but not change them."}
        </p>
      ) : null}

      <SprintGroupFilterBar
        groups={sprintGroups}
        current={filters.group}
        hrefFor={(group) => `${basePath}${ticketListQuery(filters, group)}`}
      />
      <CompactFilters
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
          sprintGroups={sprintGroups}
          canEdit={canEdit}
        />
      )}
    </main>
    </TicketModalProvider>
  );
}

function BacklogHeader({
  workspaceName,
  canEdit,
  archived = false,
}: {
  workspaceName: string;
  canEdit: boolean;
  archived?: boolean;
}) {
  return (
    <div>
      <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
        Backlog - {workspaceName}
      </h1>
      <p className="mt-0.5 text-sm text-[var(--muted)]">
        {archived
          ? "Archived tickets."
          : canEdit
            ? "Left: not in a sprint. Filter that list by review status. Right: upcoming sprints. Use + in the tab bar to create."
            : "Left: not in a sprint. Filter that list by review status. Right: upcoming sprints."}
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

function GroupsUnavailableNotice() {
  return (
    <p
      role="status"
      className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950"
    >
      {SPRINT_GROUPS_UNAVAILABLE_NOTICE}
    </p>
  );
}

function TagsUnavailableNotice() {
  return (
    <p
      role="status"
      className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950"
    >
      {TAGS_UNAVAILABLE_NOTICE}
    </p>
  );
}
