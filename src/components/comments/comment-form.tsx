"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { inputClass, primaryButtonClass } from "@/components/ui/styles";
import { postCommentAction } from "@/lib/actions/comment-actions";
import { COMMENT_MAX } from "@/lib/tickets/validate";

export type MentionChoice = { handle: string; label: string };

export function CommentForm({
  workspaceSlug,
  ticketId,
  mentionChoices,
}: {
  workspaceSlug: string;
  ticketId: string;
  mentionChoices: MentionChoice[];
}) {
  const [state, action, pending] = useActionState(postCommentAction, null);
  const formRef = useRef<HTMLFormElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (state?.success) formRef.current?.reset();
  }, [state]);

  function insertMention(handle: string) {
    const field = textRef.current;
    if (!field) return;
    const start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? start;
    const before = field.value.slice(0, start);
    const needsSpace = before.length > 0 && !/\s$/.test(before);
    const insert = `${needsSpace ? " " : ""}@${handle} `;
    field.value = before + insert + field.value.slice(end);
    const caret = before.length + insert.length;
    field.focus();
    field.setSelectionRange(caret, caret);
  }

  return (
    <form
      ref={formRef}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="workspace_slug" value={workspaceSlug} />
      <input type="hidden" name="ticket_id" value={ticketId} />
      <label htmlFor="comment-body" className="text-sm font-medium text-[var(--ink)]">
        Add a comment
      </label>
      <textarea
        id="comment-body"
        ref={textRef}
        name="body"
        rows={3}
        required
        maxLength={COMMENT_MAX}
        placeholder="Write a comment. Type @ followed by a teammate's name to mention them."
        className={inputClass}
      />
      {mentionChoices.length ? (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted)]">
          <span>Mention:</span>
          {mentionChoices.map((choice) => (
            <button
              key={choice.handle}
              type="button"
              title={choice.label}
              onClick={() => insertMention(choice.handle)}
              className="rounded border border-[var(--border)] bg-white px-1.5 py-0.5 text-[var(--ink)] hover:bg-[var(--surface-2)]"
            >
              @{choice.handle}
            </button>
          ))}
        </div>
      ) : null}
      <FormMessage state={state} />
      <div>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Posting…" : "Post comment"}
        </button>
      </div>
    </form>
  );
}
