"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CommentBody } from "@/components/comments/comment-body";
import { CommentForm } from "@/components/comments/comment-form";
import { DeleteCommentButton } from "@/components/comments/delete-comment-button";
import { secondaryButtonClass } from "@/components/ui/styles";
import {
  reloadTicketCommentsAction,
  toggleCommentReactionAction,
} from "@/lib/actions/comment-actions";
import { mentionPeople, type MentionableMember } from "@/lib/comments/mentions";
import { buildCommentTree, COMMENT_EMOJIS, type CommentNode } from "@/lib/comments/thread";
import { formatTimestamp } from "@/lib/format";
import type { CommentRow } from "@/types/app";

export function CommentSection({
  workspaceSlug,
  ticketId,
  comments,
  members,
  currentUserId,
  isAdmin,
  canPost,
  headingId,
}: {
  workspaceSlug: string;
  ticketId: string;
  comments: CommentRow[];
  members: MentionableMember[];
  currentUserId: string;
  isAdmin: boolean;
  canPost: boolean;
  headingId: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState(comments);
  const [seen, setSeen] = useState(commentKey(comments));
  const people = mentionPeople(members, currentUserId);

  if (commentKey(comments) !== seen) {
    setSeen(commentKey(comments));
    setItems(comments);
  }

  async function refresh() {
    const next = await reloadTicketCommentsAction(workspaceSlug, ticketId);
    if ("comments" in next) setItems(next.comments);
    router.refresh();
  }

  const tree = buildCommentTree(items);

  return (
    <>
      <h2 id={headingId} className="mb-4 text-base font-medium text-[var(--ink)]">
        Comments ({items.length})
      </h2>
      {tree.length === 0 ? (
        <p className="text-sm text-[var(--muted)]">No comments yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {tree.map((node) => (
            <CommentThread
              key={node.comment.id}
              node={node}
              depth={0}
              workspaceSlug={workspaceSlug}
              ticketId={ticketId}
              members={members}
              people={people}
              currentUserId={currentUserId}
              isAdmin={isAdmin}
              canPost={canPost}
              onChanged={refresh}
            />
          ))}
        </ul>
      )}
      {canPost ? (
        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <CommentForm
            workspaceSlug={workspaceSlug}
            ticketId={ticketId}
            people={people}
            label="Add a comment"
            submitLabel="Post comment"
            onDone={refresh}
          />
        </div>
      ) : (
        <p className="mt-4 text-sm text-[var(--muted)]">
          This workspace is archived, so comments are read-only.
        </p>
      )}
    </>
  );
}

function CommentThread({
  node,
  depth,
  workspaceSlug,
  ticketId,
  members,
  people,
  currentUserId,
  isAdmin,
  canPost,
  onChanged,
}: {
  node: CommentNode;
  depth: number;
  workspaceSlug: string;
  ticketId: string;
  members: MentionableMember[];
  people: { id: string; name: string }[];
  currentUserId: string;
  isAdmin: boolean;
  canPost: boolean;
  onChanged: () => void;
}) {
  const { comment } = node;
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [reactionError, setReactionError] = useState<string | null>(null);
  const mine = comment.author_id === currentUserId;

  async function react(emoji: string) {
    const data = new FormData();
    data.set("workspace_slug", workspaceSlug);
    data.set("comment_id", comment.id);
    data.set("emoji", emoji);
    setReactionError(null);
    const result = await toggleCommentReactionAction(null, data);
    if (result?.error) setReactionError(result.error);
    else onChanged();
    setEmojiOpen(false);
  }

  return (
    <li className="flex flex-col gap-3" style={{ marginLeft: Math.min(depth, 4) * 20 }}>
      <article className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
          <span>
            <strong className="text-[var(--ink)]">{comment.author_label}</strong>
            {" · "}
            {formatTimestamp(comment.created_at)}
            {comment.edited_at ? " · Edited" : null}
          </span>
          {canPost && (mine || isAdmin) ? (
            <DeleteCommentButton
              workspaceSlug={workspaceSlug}
              commentId={comment.id}
              onDeleted={onChanged}
            />
          ) : null}
        </div>
        {editing ? (
          <div className="mt-3">
            <CommentForm
              workspaceSlug={workspaceSlug}
              ticketId={ticketId}
              people={people}
              commentId={comment.id}
              initialBody={comment.body}
              label="Edit comment"
              submitLabel="Save"
              onDone={() => {
                setEditing(false);
                onChanged();
              }}
              onCancel={() => setEditing(false)}
            />
          </div>
        ) : (
          <CommentBody body={comment.body} members={members} />
        )}
        {comment.reactions.length ? (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Reactions">
            {comment.reactions.map((reaction) => (
              <li key={reaction.emoji}>
                <button
                  type="button"
                  disabled={!canPost}
                  onClick={() => void react(reaction.emoji)}
                  className={`rounded-full border px-2 py-0.5 text-xs ${
                    reaction.reacted
                      ? "border-teal-700 bg-teal-100 text-teal-900"
                      : "border-[var(--border)] bg-white text-[var(--ink)]"
                  }`}
                  aria-pressed={reaction.reacted}
                >
                  {reaction.emoji} {reaction.count}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {canPost && !editing ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={`${secondaryButtonClass} px-2 py-1 text-xs`}
              onClick={() => {
                setReplying((open) => !open);
                setEmojiOpen(false);
              }}
            >
              Reply
            </button>
            {mine ? (
              <button
                type="button"
                className={`${secondaryButtonClass} px-2 py-1 text-xs`}
                onClick={() => {
                  setEditing(true);
                  setReplying(false);
                }}
              >
                Edit
              </button>
            ) : null}
            <button
              type="button"
              className={`${secondaryButtonClass} px-2 py-1 text-xs`}
              aria-expanded={emojiOpen}
              aria-label="Add a reaction"
              onClick={() => setEmojiOpen((open) => !open)}
            >
              ☺
            </button>
            {emojiOpen ? (
              <ul
                className="flex max-w-xs flex-wrap gap-1 rounded-md border border-[var(--border)] bg-white p-1"
                role="listbox"
                aria-label="Emoji reactions"
              >
                {COMMENT_EMOJIS.map((emoji) => (
                  <li key={emoji}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={comment.reactions.some(
                        (reaction) => reaction.emoji === emoji && reaction.reacted,
                      )}
                      className="rounded px-1.5 py-1 text-base hover:bg-[var(--surface-2)]"
                      onClick={() => void react(emoji)}
                    >
                      {emoji}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {reactionError ? (
              <span role="alert" className="text-xs text-red-700">
                {reactionError}
              </span>
            ) : null}
          </div>
        ) : null}
      </article>
      {replying ? (
        <div className="border-l-2 border-[var(--border)] pl-3">
          <CommentForm
            workspaceSlug={workspaceSlug}
            ticketId={ticketId}
            people={people}
            parentId={comment.id}
            label={`Reply to ${comment.author_label}`}
            submitLabel="Post reply"
            onDone={() => {
              setReplying(false);
              onChanged();
            }}
            onCancel={() => setReplying(false)}
          />
        </div>
      ) : null}
      {node.replies.length ? (
        <ul className="flex flex-col gap-3">
          {node.replies.map((reply) => (
            <CommentThread
              key={reply.comment.id}
              node={reply}
              depth={depth + 1}
              workspaceSlug={workspaceSlug}
              ticketId={ticketId}
              members={members}
              people={people}
              currentUserId={currentUserId}
              isAdmin={isAdmin}
              canPost={canPost}
              onChanged={onChanged}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

function commentKey(comments: readonly CommentRow[]): string {
  return comments
    .map(
      (comment) =>
        `${comment.id}:${comment.body}:${comment.edited_at ?? ""}:${comment.reactions
          .map((reaction) => `${reaction.emoji}${reaction.count}${reaction.reacted ? "1" : "0"}`)
          .join(",")}`,
    )
    .join("|");
}
