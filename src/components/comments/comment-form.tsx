"use client";

import { useId, useState, type FormEvent } from "react";
import { RichTextEditor } from "@/components/intake/rich-text-editor";
import { imageFileProblem } from "@/components/backlog/ticket-image-rail";
import { FormMessage } from "@/components/ui/form-message";
import { primaryButtonClass, secondaryButtonClass } from "@/components/ui/styles";
import {
  postCommentAction,
  updateCommentAction,
} from "@/lib/actions/comment-actions";
import type { PersonChoice } from "@/lib/comments/mentions";
import { escapeHtml, looksLikeHtml } from "@/lib/intake/sanitize";
import type { ActionState } from "@/types/app";

export function CommentForm({
  workspaceSlug,
  ticketId,
  people,
  parentId,
  commentId,
  initialBody = "",
  label,
  submitLabel,
  onDone,
  onCancel,
}: {
  workspaceSlug: string;
  ticketId: string;
  people: PersonChoice[];
  parentId?: string | null;
  commentId?: string;
  initialBody?: string;
  label: string;
  submitLabel: string;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const editorId = useId();
  const [html, setHtml] = useState(() => editorHtml(initialBody));
  const [files, setFiles] = useState<Map<string, File>>(new Map());
  const [imageError, setImageError] = useState<string | null>(null);
  const [state, setState] = useState<ActionState>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData();
    data.set("workspace_slug", workspaceSlug);
    data.set("ticket_id", ticketId);
    data.set("body", html);
    if (parentId) data.set("parent_id", parentId);
    if (commentId) data.set("comment_id", commentId);
    for (const [token, file] of files) {
      data.append("inline_tokens", token);
      data.append("inline_images", file);
    }
    setPending(true);
    setState(null);
    const result = commentId
      ? await updateCommentAction(null, data)
      : await postCommentAction(null, data);
    setPending(false);
    setState(result);
    if (result?.success) {
      if (!commentId) {
        setHtml("");
        setFiles(new Map());
      }
      onDone();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <label htmlFor={editorId} className="text-sm font-medium text-[var(--ink)]">
        {label}
      </label>
      <RichTextEditor
        id={editorId}
        value={html}
        onChange={setHtml}
        peopleChoices={people}
        minHeightClass="min-h-24"
        onImageFile={async (file) => {
          const problem = imageFileProblem(file);
          if (problem) {
            setImageError(problem);
            return null;
          }
          setImageError(null);
          const token = crypto.randomUUID();
          setFiles((current) => {
            const next = new Map(current);
            next.set(token, file);
            return next;
          });
          return { src: URL.createObjectURL(file), token };
        }}
      />
      <p className="text-xs text-[var(--muted)]">
        Type @ and a name to tag someone. Use the toolbar for bold, lists, links, and images.
      </p>
      {imageError ? (
        <p role="alert" className="text-sm text-red-700">
          {imageError}
        </p>
      ) : null}
      <FormMessage state={state} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Saving…" : submitLabel}
        </button>
        {onCancel ? (
          <button type="button" onClick={onCancel} className={secondaryButtonClass}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}

function editorHtml(body: string): string {
  if (!body) return "";
  if (looksLikeHtml(body)) return body;
  return `<p>${escapeHtml(body).replace(/\n/g, "<br>")}</p>`;
}
