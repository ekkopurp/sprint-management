import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArchiveTicketButton } from "@/components/backlog/archive-ticket-button";
import { MarkReviewedButton } from "@/components/backlog/mark-reviewed-button";
import { NeedsReviewBadge } from "@/components/backlog/needs-review-badge";
import { needsIntakeReview } from "@/lib/intake/review";
import { loadIntakeTicketDetails } from "@/lib/intake/team-data";
import { ReadOnlyTicket } from "@/components/backlog/ticket-modal";
import { TicketForm } from "@/components/backlog/ticket-form";
import { CommentForm } from "@/components/comments/comment-form";
import { CommentList } from "@/components/comments/comment-list";
import { cardClass } from "@/components/ui/styles";
import { mentionHandleFor } from "@/lib/comments/mentions";
import { formatTimestamp, memberLabel } from "@/lib/format";
import { canAdmin, canComment, canEditTickets } from "@/lib/rbac";
import { listWorkspaceSprintGroups } from "@/lib/sprint-groups/data";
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

  const [members, sprints, epics, tagResult, groupResult, comments, intake] = await Promise.all([
    listWorkspaceMembers(workspace.id),
    listSprints(workspace.id),
    listEpicOptions(workspace.id),
    listWorkspaceTags(workspace.id),
    listWorkspaceSprintGroups(workspace.id),
    listTicketComments(ticket.id),
    loadIntakeTicketDetails(ticket.id),
  ]);
  const tags = tagResult.tags;
  const sprintGroups = groupResult.groups;

  const live = !workspace.archived_at;
  const canEdit = canEditTickets(workspace.role) && live;
  const canPost = canComment(workspace.role) && live;
  const reporter = members.find((m) => m.user_id === ticket.reporter_id);
  const attachmentViews = intake.attachments.map((file) => ({
    id: file.id,
    file_name: file.file_name,
    mime_type: file.mime_type,
    url: file.mime_type.startsWith("image/") ? `/api/ticket-images/${file.id}` : file.url,
  }));

  const mentionChoices = members
    .filter((m) => m.user_id !== user.id)
    .map((m) => ({ handle: mentionHandleFor(m, members), label: memberLabel(m) }));

  const supplemental = (
    <>
      {!canEditTickets(workspace.role) ? (
        <p className="text-sm text-[var(--muted)]">
          You have view access, so this ticket is read-only for you. You can still comment.
        </p>
      ) : null}
      {ticket.source === "intake" || intake.addendums.length ? (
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
    </>
  );

  return (
    <main className="flex flex-col gap-6">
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
        <TicketForm
          mode="edit"
          descriptionPresentation="view-until-edit"
          showImageRail
          workspaceSlug={workspace.slug}
          members={members}
          sprints={sprints}
          epics={epics}
          tags={tags}
          tagsUnavailable={tagResult.unavailable}
          sprintGroups={sprintGroups}
          sprintGroupsUnavailable={groupResult.unavailable}
          ticket={ticket}
          attachments={attachmentViews}
          belowFields={supplemental}
        />
      ) : (
        <ReadOnlyTicket
          ticket={ticket}
          workspaceSlug={workspace.slug}
          members={members}
          sprints={sprints}
          epics={epics}
          tags={tags}
          sprintGroups={sprintGroups}
          attachments={attachmentViews}
          fillHeight={false}
          belowFields={supplemental}
        />
      )}
    </main>
  );
}
