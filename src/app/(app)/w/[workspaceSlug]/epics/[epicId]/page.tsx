import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PriorityBadge, SizeBadge, TypeBadge } from "@/components/backlog/badges";
import { ArchiveEpicButton } from "@/components/epics/archive-epic-button";
import { AttachTicketsForm } from "@/components/epics/attach-tickets-form";
import { DetachTicketButton } from "@/components/epics/detach-ticket-button";
import { EpicForm } from "@/components/epics/epic-form";
import { EpicProgressBar } from "@/components/epics/epic-progress-bar";
import { cardClass } from "@/components/ui/styles";
import {
  ATTACHABLE_TICKET_LIMIT,
  EPIC_TICKET_LIMIT,
  epicTotals,
  getEpicRecord,
  listEpicTickets,
  listTicketsWithoutEpic,
} from "@/lib/epics/data";
import { EMPTY_EPIC_TOTALS, groupTicketsByStage, isEpicOverdue } from "@/lib/epics/rules";
import { memberLabel } from "@/lib/format";
import { canEditTickets } from "@/lib/rbac";
import type { RawSearchParams } from "@/lib/tickets/filters";
import { isUuid } from "@/lib/tickets/options";
import { listSprints } from "@/lib/tickets/data";
import {
  getWorkspaceAccess,
  listWorkspaceMembers,
  listWorkspaceStages,
} from "@/lib/workspaces/data";
import type { EpicTicket } from "@/types/app";
import { EmptyState } from "@/components/ui/empty-state";
import { PageLoading } from "@/components/ui/page-loading";

export default function EpicPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string; epicId: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  return (
    <Suspense fallback={<PageLoading label="Loading epic…" />}>
      <Epic params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Epic({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceSlug: string; epicId: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const { workspaceSlug, epicId } = await params;
  if (!isUuid(epicId)) notFound();
  const { view: viewParam } = await searchParams;
  const view = (Array.isArray(viewParam) ? viewParam[0] : viewParam) === "stages" ? "stages" : "list";

  const workspace = await getWorkspaceAccess(workspaceSlug);
  if (!workspace) notFound();
  const epic = await getEpicRecord(workspace.id, epicId);
  if (!epic) notFound();

  const archived = Boolean(epic.archived_at);
  const canEdit = canEditTickets(workspace.role) && !workspace.archived_at;
  const canChangeTickets = canEdit && !archived;

  const [stages, members, sprints, totalsMap, { tickets, truncated }, candidates] =
    await Promise.all([
      listWorkspaceStages(workspace.id),
      listWorkspaceMembers(workspace.id),
      listSprints(workspace.id),
      epicTotals(workspace.id, epic.id),
      listEpicTickets(workspace.id, epic.id),
      canChangeTickets ? listTicketsWithoutEpic(workspace.id) : Promise.resolve([]),
    ]);

  const totals = totalsMap.get(epic.id) ?? EMPTY_EPIC_TOTALS;
  const overdue = !archived && isEpicOverdue(epic.target_date, totals);
  const owner = members.find((m) => m.user_id === epic.owner_id);
  const sprintName = new Map(sprints.map((s) => [s.id, s.name]));
  const stageName = new Map(stages.map((s) => [s.id, s.name]));
  const doneStageIds = new Set(stages.filter((s) => s.is_done).map((s) => s.id));
  const assigneeName = new Map(members.map((m) => [m.user_id, memberLabel(m)]));
  const groups = groupTicketsByStage(stages, tickets);
  const base = `/w/${workspace.slug}/epics/${epic.id}`;

  function sprintLabel(ticket: EpicTicket): string {
    if (!ticket.sprint_id) return "Backlog";
    return sprintName.get(ticket.sprint_id) ?? "Sprint";
  }

  return (
    <main className="flex flex-col gap-6">
      <div>
        <Link
          href={`/w/${workspace.slug}/epics${archived ? "?archived=1" : ""}`}
          className="text-sm text-[var(--muted)] hover:text-[var(--ink)] hover:underline"
        >
          ← Back to epics
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-[var(--ink)]">
            <span
              aria-hidden
              className="h-3 w-3 shrink-0 rounded-full"
              style={{ backgroundColor: epic.color || "var(--border)" }}
            />
            {epic.title}
          </h1>
          {canEdit ? (
            <ArchiveEpicButton
              workspaceSlug={workspace.slug}
              epicId={epic.id}
              archived={archived}
            />
          ) : null}
        </div>
        {archived ? (
          <p
            role="status"
            className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
          >
            This epic is archived, so it is hidden from the default views and read-only. Its
            tickets keep their link to it.
            {canEdit ? " Restore it to edit it or add tickets." : ""}
          </p>
        ) : null}
        {overdue ? (
          <p
            role="status"
            className="mt-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
          >
            The target date ({epic.target_date}) has passed and not every ticket is done.
          </p>
        ) : null}
        {!canEditTickets(workspace.role) ? (
          <p className="mt-2 text-sm text-[var(--muted)]">
            You have view access, so this epic is read-only for you. You can still open a ticket
            and comment.
          </p>
        ) : null}
      </div>

      <section className={cardClass} aria-labelledby="progress-heading">
        <h2 id="progress-heading" className="mb-3 text-base font-medium text-[var(--ink)]">
          Progress
        </h2>
        <EpicProgressBar totals={totals} color={epic.color} label="Epic completion" />
        <ul className="mt-4 flex flex-wrap gap-2" aria-label="Tickets per stage">
          {groups.map((group) => (
            <li
              key={group.stage.id}
              className={`rounded-full border px-3 py-1 text-xs ${
                group.stage.is_done
                  ? "border-teal-300 bg-teal-50 text-teal-900"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink)]"
              }`}
            >
              {group.stage.name}
              {group.stage.is_done ? " ✓" : ""}: <strong>{group.tickets.length}</strong>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-[var(--muted)]">
          Counts every open ticket in the epic, whichever sprint it is in (or the backlog).
          Archived tickets are left out. Done means the ticket is in a stage marked finished.
        </p>
      </section>

      {canChangeTickets ? (
        <section className={cardClass} aria-labelledby="details-heading">
          <details>
            <summary
              id="details-heading"
              className="cursor-pointer text-base font-medium text-[var(--ink)]"
            >
              Edit epic details
            </summary>
            <div className="mt-4">
              <EpicForm
                mode="edit"
                workspaceSlug={workspace.slug}
                members={members}
                epic={epic}
              />
            </div>
          </details>
        </section>
      ) : (
        <section className={cardClass} aria-labelledby="details-heading">
          <h2 id="details-heading" className="mb-4 text-base font-medium text-[var(--ink)]">
            Details
          </h2>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
            <div className="sm:col-span-3">
              <dt className="text-xs text-[var(--muted)]">Description</dt>
              <dd className="mt-1 whitespace-pre-wrap break-words text-[var(--ink)]">
                {epic.description || <span className="text-[var(--muted)]">No description.</span>}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--muted)]">Owner</dt>
              <dd className="mt-1 text-[var(--ink)]">
                {owner ? memberLabel(owner) : epic.owner_id ? "Former member" : "No owner"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--muted)]">Target date</dt>
              <dd className="mt-1 text-[var(--ink)]">{epic.target_date ?? "None"}</dd>
            </div>
          </dl>
        </section>
      )}

      <section aria-labelledby="tickets-heading" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="tickets-heading" className="text-base font-medium text-[var(--ink)]">
            {tickets.length} {tickets.length === 1 ? "ticket" : "tickets"}
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <nav aria-label="Ticket view" className="flex overflow-hidden rounded-md border border-[var(--border)]">
              {[
                { href: base, label: "List", active: view === "list" },
                { href: `${base}?view=stages`, label: "By stage", active: view === "stages" },
              ].map((tab) => (
                <Link
                  key={tab.label}
                  href={tab.href}
                  aria-current={tab.active ? "page" : undefined}
                  className={`px-3 py-1.5 ${
                    tab.active
                      ? "bg-[var(--accent)] font-medium text-white"
                      : "bg-white text-[var(--ink)] hover:bg-[var(--surface-2)]"
                  }`}
                >
                  {tab.label}
                </Link>
              ))}
            </nav>
            <Link
              href={`/w/${workspace.slug}/backlog?epic=${epic.id}`}
              className="underline"
            >
              Open in backlog
            </Link>
          </div>
        </div>
        {truncated ? (
          <p role="status" className="text-sm text-amber-900">
            Showing the first {EPIC_TICKET_LIMIT} tickets of this epic.
          </p>
        ) : null}

        {tickets.length === 0 ? (
          <EmptyState>
            No tickets in this epic yet.
            {canChangeTickets ? " Add some below." : ""}
          </EmptyState>
        ) : view === "list" ? (
          <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-white shadow-sm">
            <table className="w-full min-w-[48rem] text-left text-sm">
              <thead className="border-b border-[var(--border)] bg-[var(--surface)] text-xs uppercase tracking-wide text-[var(--muted)]">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">#</th>
                  <th scope="col" className="px-3 py-2 font-medium">Ticket</th>
                  <th scope="col" className="px-3 py-2 font-medium">Stage</th>
                  <th scope="col" className="px-3 py-2 font-medium">Sprint</th>
                  <th scope="col" className="px-3 py-2 font-medium">Size</th>
                  <th scope="col" className="px-3 py-2 font-medium">Assignees</th>
                  {canChangeTickets ? (
                    <th scope="col" className="px-3 py-2 font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {tickets.map((ticket) => (
                  <tr key={ticket.id} className="align-top">
                    <td className="whitespace-nowrap px-3 py-2 text-[var(--muted)]">{ticket.number}</td>
                    <td className="px-3 py-2">
                      <Link
                        href={`/w/${workspace.slug}/backlog/${ticket.number}`}
                        className="font-medium text-[var(--ink)] hover:underline"
                      >
                        {ticket.title}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <TypeBadge type={ticket.ticket_type} />
                        <PriorityBadge priority={ticket.priority} />
                      </div>
                    </td>
                    <td className="px-3 py-2 text-[var(--ink)]">
                      {stageName.get(ticket.stage_id) ?? "—"}
                      {doneStageIds.has(ticket.stage_id) ? (
                        <span className="ml-1 text-teal-700" title="Counts as finished">✓</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-[var(--ink)]">
                      {ticket.sprint_id ? (
                        <Link
                          href={`/w/${workspace.slug}/board/${ticket.sprint_id}`}
                          className="hover:underline"
                        >
                          {sprintLabel(ticket)}
                        </Link>
                      ) : (
                        <span className="text-[var(--muted)]">Backlog</span>
                      )}
                    </td>
                    <td className="px-3 py-2"><SizeBadge size={ticket.size} /></td>
                    <td className="px-3 py-2 text-[var(--ink)]">
                      {ticket.assignee_ids
                        .map((id) => assigneeName.get(id))
                        .filter((name): name is string => Boolean(name))
                        .join(", ") || (
                        <span className="text-[var(--muted)]">Unassigned</span>
                      )}
                    </td>
                    {canChangeTickets ? (
                      <td className="px-3 py-2">
                        <DetachTicketButton
                          workspaceSlug={workspace.slug}
                          epicId={epic.id}
                          ticketId={ticket.id}
                          ticketNumber={ticket.number}
                        />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-3" data-testid="epic-stages">
            {groups.map((group) => (
              <section
                key={group.stage.id}
                aria-label={`${group.stage.name} column`}
                className="flex w-64 shrink-0 flex-col rounded-lg border border-[var(--border)] bg-[var(--surface)]"
              >
                <header className="border-b border-[var(--border)] px-3 py-2">
                  <h3 className="text-sm font-medium text-[var(--ink)]">
                    {group.stage.name}
                    {group.stage.is_done ? (
                      <span className="ml-1 text-teal-700" title="Counts as finished">✓</span>
                    ) : null}
                  </h3>
                  <p className="text-xs text-[var(--muted)]">
                    {group.tickets.length} {group.tickets.length === 1 ? "ticket" : "tickets"}
                    {group.points ? ` · ${group.points} pts` : ""}
                  </p>
                </header>
                <ul className="flex min-h-16 flex-1 flex-col gap-2 p-2">
                  {group.tickets.map((ticket) => (
                    <li
                      key={ticket.id}
                      className="rounded-md border border-[var(--border)] bg-white p-3 shadow-sm"
                    >
                      <p className="text-sm font-medium leading-snug text-[var(--ink)]">
                        <span className="mr-1 text-xs font-normal text-[var(--muted)]">
                          #{ticket.number}
                        </span>
                        <Link
                          href={`/w/${workspace.slug}/backlog/${ticket.number}`}
                          className="hover:underline"
                        >
                          {ticket.title}
                        </Link>
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <TypeBadge type={ticket.ticket_type} />
                        <SizeBadge size={ticket.size} />
                      </div>
                      <p className="mt-2 truncate text-xs text-[var(--muted)]">
                        {sprintLabel(ticket)}
                      </p>
                    </li>
                  ))}
                  {group.tickets.length === 0 ? (
                    <li className="px-1 py-3 text-center text-xs text-[var(--muted)]">No tickets</li>
                  ) : null}
                </ul>
              </section>
            ))}
          </div>
        )}
      </section>

      {canChangeTickets ? (
        <section className={cardClass} aria-labelledby="add-tickets-heading">
          <details>
            <summary
              id="add-tickets-heading"
              className="cursor-pointer text-base font-medium text-[var(--ink)]"
            >
              Add tickets that have no epic ({candidates.length}
              {candidates.length === ATTACHABLE_TICKET_LIMIT ? "+" : ""})
            </summary>
            <p className="mb-3 mt-2 text-sm text-[var(--muted)]">
              A ticket can have only one epic. To move a ticket from another epic, change its Epic
              on the ticket page.
            </p>
            {candidates.length ? (
              <AttachTicketsForm
                workspaceSlug={workspace.slug}
                epicId={epic.id}
                candidates={candidates}
              />
            ) : (
              <p className="text-sm text-[var(--muted)]">
                Every open ticket already has an epic.{" "}
                <Link href={`/w/${workspace.slug}/backlog`} className="underline">
                  Open the backlog
                </Link>{" "}
                to create more.
              </p>
            )}
          </details>
        </section>
      ) : null}
    </main>
  );
}
