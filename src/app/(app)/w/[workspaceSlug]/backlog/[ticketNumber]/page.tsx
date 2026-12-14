import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArchiveTicketButton } from "@/components/backlog/archive-ticket-button";
import { PriorityBadge, SizeBadge, TagChip, TypeBadge } from "@/components/backlog/badges";
import { MarkReviewedButton } from "@/components/backlog/mark-reviewed-button";
import { NeedsReviewBadge } from "@/components/backlog/needs-review-badge";
import { TicketDescription } from "@/components/backlog/ticket-description";
import { needsIntakeReview } from "@/lib/intake/review";
import { loadIntakeTicketDetails } from "@/lib/intake/team-data";
import { TicketForm } from "@/components/backlog/ticket-form";
import { CommentForm } from "@/components/comments/comment-form";
import { CommentList } from "@/components/comments/comment-list";
import { cardClass } from "@/components/ui/styles";
import { mentionHandleFor } from "@/lib/comments/mentions";
import { epicOptionLabel } from "@/lib/epics/rules";
import { formatTimestamp, memberLabel } from "@/lib/format";
import { canAdmin, canComment, canEditTickets } from "@/lib/rbac";
import {
  getTicketByNumber,
  listEpicOptions,
  listSprints,
  listTicketComments,
  listWorkspaceTags,
} from "@/lib/tickets/data";
import { PageLoading } from "@/components/ui/page-loading";
import {
  getCurrentUser,
  getWorkspaceAccess,
  listWorkspaceMembers,
} from "@/lib/workspaces/data";

export default function TicketPage({
  params,
}: {
  params: Promise<{ workspaceSlug: string; ticketNumber: string }>;
}) {
  return (
    <Suspense fallback={<PageLoading label="Loading ticket…" />}>
      <Ticket params={params} />
    </Suspense>
  );
}

async function Ticket({
  params,
}: {
  params: Promise<{ workspaceSlug: string; ticketNumber: string }>;
}) {
  const { workspaceSlug, ticketNumber } = await params;
  if (!/^[1-9]\d{0,8}$/.test(ticketNumber)) notFound();

  const [workspace, user] = await Promise.all([
    getWorkspaceAccess(workspaceSlug),
    getCurrentUser(),
  ]);
  if (!workspace || !user) notFound();

  const ticket = await getTicketByNumber(workspace.id, Number(ticketNumber));
  if (!ticket) notFound();

  const [members, sprints, epics, tagResult, comments, intake] = await Promise.all([
    listWorkspaceMembers(workspace.id),
    listSprints(workspace.id),
    listEpicOptions(workspace.id),
    listWorkspaceTags(workspace.id),
    listTicketComments(ticket.id),
    loadIntakeTicketDetails(ticket.id),
  ]);
  const tags = tagResult.tags;

  const live = !workspace.archived_at;
  const canEdit = canEditTickets(workspace.role) && live;
  const canPost = canComment(workspace.role) && live;
  const ticketTags = ticket.tag_ids
    .map((id) => tags.find((t) => t.id === id))
    .filter((t): t is NonNullable<typeof t> => Boolean(t));

  const assignees = ticket.assignee_ids
    .map((id) => members.find((m) => m.user_id === id))
    .filter((m): m is NonNullable<typeof m> => Boolean(m));
  const reporter = members.find((m) => m.user_id === ticket.reporter_id);
  const sprint = sprints.find((s) => s.id === ticket.sprint_id);
  const epic = epics.find((e) => e.id === ticket.epic_id);

  const mentionChoices = members
    .filter((m) => m.user_id !== user.id)
    .map((m) => ({ handle: mentionHandleFor(m, members), label: memberLabel(m) }));

  return (
    <main className="flex max-w-3xl flex-col gap-6">
      <div>
        <Link
          href={`/w/${workspace.slug}/backlog`}
          className="text-sm text-[var(--muted)] hover:text-[var(--ink)] hover:underline"
        >
          ← Back to backlog
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
            <span className="text-[var(--muted)]">#{ticket.number}</span> {ticket.title}
          </h1>
          <div className="flex flex-wrap items-start gap-2">
            {canEdit && needsIntakeReview(ticket) ? (
              <MarkReviewedButton workspaceSlug={workspace.slug} ticketId={ticket.id} />
            ) : null}
            {canEdit ? (
              <ArchiveTicketButton
                workspaceSlug={workspace.slug}
                ticketId={ticket.id}
                archived={Boolean(ticket.archived_at)}
              />
            ) : null}
          </div>
        </div>
        {needsIntakeReview(ticket) ? (
          <div className="mt-2 flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2">
            <NeedsReviewBadge />
            <p className="text-sm text-amber-950">
              This intake ticket has not been reviewed by the tech team yet.
            </p>
          </div>
        ) : null}
        {ticket.archived_at ? (
          <p
            role="status"
            className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
          >
            This ticket is archived
            {canEdit ? ". Restore it to edit it or move it to a sprint." : "."}
          </p>
        ) : null}
        <p className="mt-2 text-xs text-[var(--muted)]">
          Reported by{" "}
          {ticket.submitter_name
            ? ticket.submitter_name
            : reporter
              ? memberLabel(reporter)
              : "someone who has since left"}{" "}
          · created {formatTimestamp(ticket.created_at)} · updated{" "}
          {formatTimestamp(ticket.updated_at)}
          {ticket.source === "intake" ? ` · ${ticket.request_count ?? 0} requests` : ""}
        </p>
      </div>

      {canEdit && !ticket.archived_at ? (
        <section className={cardClass} aria-labelledby="details-heading">
          <h2 id="details-heading" className="mb-4 text-base font-medium text-[var(--ink)]">
            Details
          </h2>
          <TicketForm
            mode="edit"
            workspaceSlug={workspace.slug}
            members={members}
            sprints={sprints}
            epics={epics}
            tags={tags}
            tagsUnavailable={tagResult.unavailable}
            ticket={ticket}
          />
        </section>
      ) : (
        <section className={cardClass} aria-labelledby="details-heading">
          <h2 id="details-heading" className="mb-4 text-base font-medium text-[var(--ink)]">
            Details
          </h2>
          {!canEditTickets(workspace.role) ? (
            <p className="mb-4 text-sm text-[var(--muted)]">
              You have view access, so this ticket is read-only for you. You can still comment.
            </p>
          ) : null}
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div className="sm:col-span-2">
              <dt className="text-xs text-[var(--muted)]">Description</dt>
              <dd className="mt-1 text-[var(--ink)]">
                <TicketDescription description={ticket.description} />
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--muted)]">Type</dt>
              <dd className="mt-1"><TypeBadge type={ticket.ticket_type} /></dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--muted)]">Priority</dt>
              <dd className="mt-1"><PriorityBadge priority={ticket.priority} /></dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--muted)]">Size</dt>
              <dd className="mt-1"><SizeBadge size={ticket.size} /></dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--muted)]">Assignees</dt>
              <dd className="mt-1 text-[var(--ink)]">
                {assignees.length
                  ? assignees.map((a) => memberLabel(a)).join(", ")
                  : "Unassigned"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--muted)]">Sprint</dt>
              <dd className="mt-1 text-[var(--ink)]">
                {sprint ? `${sprint.name} (${sprint.status})` : "Backlog (no sprint)"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--muted)]">Epic</dt>
              <dd className="mt-1 text-[var(--ink)]">
                {epic ? (
                  <Link
                    href={`/w/${workspace.slug}/epics/${epic.id}`}
                    className="underline"
                  >
                    {epicOptionLabel(epic)}
                  </Link>
                ) : (
                  "No epic"
                )}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-[var(--muted)]">Tags</dt>
              <dd className="mt-1 flex flex-wrap gap-1">
                {ticketTags.length ? (
                  ticketTags.map((tag) => (
                    <TagChip key={tag.id} name={tag.name} color={tag.color} />
                  ))
                ) : (
                  <span className="text-[var(--muted)]">No tags</span>
                )}
              </dd>
            </div>
          </dl>
        </section>
      )}

      {ticket.source === "intake" || intake.addendums.length || intake.attachments.length ? (
        <section className={cardClass} aria-labelledby="intake-heading">
          <h2 id="intake-heading" className="mb-4 text-base font-medium text-[var(--ink)]">
            Intake details
          </h2>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-[var(--muted)]">Submitter</dt>
              <dd className="mt-1 text-[var(--ink)]">{ticket.submitter_name || "Not recorded"}</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--muted)]">Requests</dt>
              <dd className="mt-1 text-[var(--ink)]">{ticket.request_count ?? 0}</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--muted)]">Subscribers</dt>
              <dd className="mt-1 text-[var(--ink)]">{intake.subscriberCount}</dd>
            </div>
            <div>
              <dt className="text-xs text-[var(--muted)]">Upvotes</dt>
              <dd className="mt-1 text-[var(--ink)]">{intake.upvoteCount}</dd>
            </div>
          </dl>
          <div className="mt-4">
            <h3 className="text-sm font-medium text-[var(--ink)]">Description</h3>
            <div className="mt-1 text-sm">
              <TicketDescription description={ticket.description} />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-sm font-medium text-[var(--ink)]">Addendums</h3>
            {intake.addendums.length ? (
              <ul className="mt-2 flex flex-col gap-2">
                {intake.addendums.map((item) => (
                  <li key={item.id} className="rounded-md border border-[var(--border)] px-3 py-2 text-sm">
                    <p className="text-xs text-[var(--muted)]">{item.submitter_name}</p>
                    <p className="mt-1 whitespace-pre-wrap text-[var(--ink)]">{item.body}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-[var(--muted)]">No addendums.</p>
            )}
          </div>
          <div className="mt-4">
            <h3 className="text-sm font-medium text-[var(--ink)]">Attachments</h3>
            {intake.attachments.length ? (
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {intake.attachments.map((file) => (
                  <li key={file.id}>
                    {file.url ? (
                      <a href={file.url} className="text-[var(--accent)] underline" target="_blank" rel="noreferrer">
                        {file.file_name}
                      </a>
                    ) : (
                      <span>{file.file_name}</span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-[var(--muted)]">No attachments.</p>
            )}
          </div>
        </section>
      ) : null}

      <section className={cardClass} aria-labelledby="comments-heading">
        <h2 id="comments-heading" className="mb-4 text-base font-medium text-[var(--ink)]">
          Comments ({comments.length})
        </h2>
        <CommentList
          workspaceSlug={workspace.slug}
          comments={comments}
          members={members}
          currentUserId={user.id}
          isAdmin={canAdmin(workspace.role)}
          canDelete={canPost}
        />
        {canPost ? (
          <div className="mt-5 border-t border-[var(--border)] pt-4">
            <CommentForm
              workspaceSlug={workspace.slug}
              ticketId={ticket.id}
              mentionChoices={mentionChoices}
            />
          </div>
        ) : (
          <p className="mt-4 text-sm text-[var(--muted)]">
            This workspace is archived, so comments are read-only.
          </p>
        )}
      </section>
    </main>
  );
}
