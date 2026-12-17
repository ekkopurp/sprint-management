"use client";

import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { ArchiveTicketButton } from "@/components/backlog/archive-ticket-button";
import { MarkReviewedButton } from "@/components/backlog/mark-reviewed-button";
import { PriorityBadge, SizeBadge, TagChip, TypeBadge } from "@/components/backlog/badges";
import { SprintGroupChips } from "@/components/sprint-groups/sprint-group-picker";
import { TicketDescription } from "@/components/backlog/ticket-description";
import { TicketForm } from "@/components/backlog/ticket-form";
import { TicketImageLayout } from "@/components/backlog/ticket-image-layout";
import { TicketImageRail } from "@/components/backlog/ticket-image-rail";
import { CommentForm } from "@/components/comments/comment-form";
import { CommentList } from "@/components/comments/comment-list";
import { ModalShell } from "@/components/ui/modal-shell";
import { cardClass } from "@/components/ui/styles";
import {
  loadTicketPanelAction,
  type TicketAttachmentView,
  type TicketPanelData,
} from "@/lib/actions/ticket-panel";
import { mentionHandleFor } from "@/lib/comments/mentions";
import { epicOptionLabel } from "@/lib/epics/rules";
import { memberLabel } from "@/lib/format";
import { needsIntakeReview } from "@/lib/intake/review";
import { sideGalleryImageCount } from "@/lib/tickets/image-rail";
import type {
  BacklogTicket,
  EpicOption,
  MemberRow,
  SprintGroupOption,
  SprintOption,
  TagOption,
} from "@/types/app";

export const TicketModalContext = createContext<((ticket: BacklogTicket) => void) | null>(null);

export function useTicketModal() {
  return useContext(TicketModalContext);
}

export function TicketModalProvider({
  children,
  workspaceSlug,
  members,
  sprints,
  epics,
  tags,
  tagsUnavailable = false,
  sprintGroups = [],
  sprintGroupsUnavailable = false,
  canEdit,
}: {
  children: React.ReactNode;
  workspaceSlug: string;
  members: MemberRow[];
  sprints: SprintOption[];
  epics: EpicOption[];
  tags: TagOption[];
  tagsUnavailable?: boolean;
  sprintGroups?: SprintGroupOption[];
  sprintGroupsUnavailable?: boolean;
  canEdit: boolean;
}) {
  const [ticket, setTicket] = useState<BacklogTicket | null>(null);
  return (
    <TicketModalContext.Provider value={setTicket}>
      {children}
      <TicketViewModal
        ticket={ticket}
        onClose={() => setTicket(null)}
        workspaceSlug={workspaceSlug}
        members={members}
        sprints={sprints}
        epics={epics}
        tags={tags}
        tagsUnavailable={tagsUnavailable}
        sprintGroups={sprintGroups}
        sprintGroupsUnavailable={sprintGroupsUnavailable}
        canEdit={canEdit}
      />
    </TicketModalContext.Provider>
  );
}

function TicketViewModal({
  ticket,
  onClose,
  workspaceSlug,
  members,
  sprints,
  epics,
  tags,
  tagsUnavailable,
  sprintGroups,
  sprintGroupsUnavailable,
  canEdit,
}: {
  ticket: BacklogTicket | null;
  onClose: () => void;
  workspaceSlug: string;
  members: MemberRow[];
  sprints: SprintOption[];
  epics: EpicOption[];
  tags: TagOption[];
  tagsUnavailable: boolean;
  sprintGroups: SprintGroupOption[];
  sprintGroupsUnavailable: boolean;
  canEdit: boolean;
}) {
  const [panel, setPanel] = useState<TicketPanelData | null>(null);
  const [attachments, setAttachments] = useState<TicketAttachmentView[]>([]);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [loadedTicketId, setLoadedTicketId] = useState<string | null>(null);

  useEffect(() => {
    if (!ticket) return;
    let cancel = false;
    const ticketId = ticket.id;
    void loadTicketPanelAction(workspaceSlug, ticketId).then((result) => {
      if (cancel) return;
      setLoadedTicketId(ticketId);
      if ("error" in result) {
        setPanelError(result.error);
        setPanel(null);
        setAttachments([]);
        return;
      }
      setPanelError(null);
      setPanel(result);
      setAttachments(result.attachments);
    });
    return () => {
      cancel = true;
    };
  }, [ticket, workspaceSlug]);

  const panelReady = ticket != null && loadedTicketId === ticket.id && !panelError;

  const readOnly = !ticket || !canEdit || Boolean(ticket.archived_at);
  const mentionChoices =
    panel == null
      ? []
      : members
          .filter((member) => member.user_id !== panel.currentUserId)
          .map((member) => ({
            handle: mentionHandleFor(member, members),
            label: memberLabel(member),
          }));

  const comments = ticket ? (
    <section className={cardClass} aria-labelledby="modal-comments-heading">
      <h2 id="modal-comments-heading" className="mb-4 text-base font-medium text-[var(--ink)]">
        Comments ({panel?.comments.length ?? 0})
      </h2>
      {panelError && loadedTicketId === ticket.id ? (
        <p className="text-sm text-red-700">{panelError}</p>
      ) : null}
      {panelReady && panel ? (
        <>
          <CommentList
            workspaceSlug={workspaceSlug}
            comments={panel.comments}
            members={members}
            currentUserId={panel.currentUserId}
            isAdmin={panel.isAdmin}
            canDelete={panel.canComment}
          />
          {panel.canComment ? (
            <div className="mt-5 border-t border-[var(--border)] pt-4">
              <CommentForm
                workspaceSlug={workspaceSlug}
                ticketId={ticket.id}
                mentionChoices={mentionChoices}
              />
            </div>
          ) : null}
        </>
      ) : panelError && loadedTicketId === ticket.id ? null : (
        <p className="text-sm text-[var(--muted)]">Loading comments…</p>
      )}
    </section>
  ) : null;

  return (
    <ModalShell
      open={Boolean(ticket)}
      title={ticket ? `#${ticket.number} ${ticket.title}` : "Ticket"}
      onClose={onClose}
      size="screen"
    >
      {ticket ? (
        <div className="flex h-full min-h-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-end gap-2">
            {canEdit && needsIntakeReview(ticket) ? (
              <MarkReviewedButton workspaceSlug={workspaceSlug} ticketId={ticket.id} />
            ) : null}
            {canEdit ? (
              <ArchiveTicketButton
                workspaceSlug={workspaceSlug}
                ticketId={ticket.id}
                archived={Boolean(ticket.archived_at)}
              />
            ) : null}
          </div>
          {readOnly ? (
            <ReadOnlyTicket
              ticket={ticket}
              workspaceSlug={workspaceSlug}
              members={members}
              sprints={sprints}
              epics={epics}
              tags={tags}
              sprintGroups={sprintGroups}
              attachments={attachments}
              imageGalleryReady={loadedTicketId === ticket.id}
              belowFields={comments}
            />
          ) : (
            <TicketForm
              key={ticket.id}
              mode="edit"
              variant="page"
              fillHeight
              showImageRail
              descriptionPresentation="view-until-edit"
              workspaceSlug={workspaceSlug}
              members={members}
              sprints={sprints}
              epics={epics}
              tags={tags}
              tagsUnavailable={tagsUnavailable}
              sprintGroups={sprintGroups}
              sprintGroupsUnavailable={sprintGroupsUnavailable}
              ticket={ticket}
              attachments={attachments}
              imageGalleryReady={loadedTicketId === ticket.id}
              belowFields={comments}
              onSaved={() => {
                void loadTicketPanelAction(workspaceSlug, ticket.id).then((result) => {
                  if ("error" in result) return;
                  setPanel(result);
                  setAttachments(result.attachments);
                });
              }}
            />
          )}
        </div>
      ) : null}
    </ModalShell>
  );
}

export function ReadOnlyTicket({
  ticket,
  workspaceSlug,
  members,
  sprints,
  epics,
  tags,
  sprintGroups = [],
  attachments,
  imageGalleryReady = true,
  belowFields,
  fillHeight = true,
}: {
  ticket: BacklogTicket;
  workspaceSlug: string;
  members: MemberRow[];
  sprints: SprintOption[];
  epics: EpicOption[];
  tags: TagOption[];
  sprintGroups?: SprintGroupOption[];
  attachments: TicketAttachmentView[];
  imageGalleryReady?: boolean;
  belowFields?: React.ReactNode;
  fillHeight?: boolean;
}) {
  const [hoveredImageId, setHoveredImageId] = useState<string | null>(null);
  const assignees = ticket.assignee_ids
    .map((id) => members.find((member) => member.user_id === id))
    .filter((member): member is MemberRow => Boolean(member));
  const sprint = sprints.find((item) => item.id === ticket.sprint_id);
  const epic = epics.find((item) => item.id === ticket.epic_id);
  const ticketTags = ticket.tag_ids
    .map((id) => tags.find((tag) => tag.id === id))
    .filter((tag): tag is TagOption => Boolean(tag));
  const columnClass = fillHeight ? "min-h-0 overflow-y-auto" : "";
  const imageNames: Record<string, string> = {};
  for (const file of attachments) {
    if (file.mime_type.startsWith("image/")) imageNames[file.id.toLowerCase()] = file.file_name;
  }

  return (
    <TicketImageLayout
      scopeId={ticket.id}
      hasImages={sideGalleryImageCount(ticket.description ?? "", attachments, 0) > 0}
      galleryReady={imageGalleryReady}
      fillHeight={fillHeight}
      content={
      <div className={`flex flex-col gap-6 ${columnClass}`}>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          <div className="sm:col-span-2">
            <dt className="text-xs text-[var(--muted)]">Description</dt>
            <dd className="mt-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2">
              <TicketDescription
                description={ticket.description}
                imageNames={imageNames}
                onImageHover={setHoveredImageId}
              />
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
            <dd className="mt-1">
              {assignees.length ? assignees.map((person) => memberLabel(person)).join(", ") : "Unassigned"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--muted)]">Sprint</dt>
            <dd className="mt-1">{sprint ? `${sprint.name} (${sprint.status})` : "Backlog (no sprint)"}</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--muted)]">Epic</dt>
            <dd className="mt-1">
              {epic ? (
                <Link href={`/w/${workspaceSlug}/epics/${epic.id}`} className="underline">
                  {epicOptionLabel(epic)}
                </Link>
              ) : (
                "No epic"
              )}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-[var(--muted)]">Sprint Group</dt>
            <dd className="mt-1 flex flex-wrap gap-1">
              {(ticket.sprint_group_ids?.length ?? 0) > 0 ? (
                <SprintGroupChips groups={sprintGroups} ids={ticket.sprint_group_ids} />
              ) : (
                <span className="text-[var(--muted)]">No sprint group</span>
              )}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-[var(--muted)]">Tags</dt>
            <dd className="mt-1 flex flex-wrap gap-1">
              {ticketTags.length ? (
                ticketTags.map((tag) => <TagChip key={tag.id} name={tag.name} color={tag.color} />)
              ) : (
                <span className="text-[var(--muted)]">No tags</span>
              )}
            </dd>
          </div>
        </dl>
        {belowFields}
      </div>
      }
      rail={({ id, onHide }) => (
      <div className={columnClass}>
        <TicketImageRail
          descriptionHtml={ticket.description ?? ""}
          attachments={attachments}
          pendingFiles={[]}
          canAdd={false}
          panelId={id}
          onHide={onHide}
          highlightedId={hoveredImageId}
          onAddFiles={() => {}}
          onRemovePending={() => {}}
        />
      </div>
      )}
    />
  );
}
