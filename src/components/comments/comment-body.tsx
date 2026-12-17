"use client";

import { segmentComment, type MentionableMember } from "@/lib/comments/mentions";
import { looksLikeHtml, sanitizeIntakeHtml } from "@/lib/intake/sanitize";

const RICH_CLASS =
  "break-words text-sm text-[var(--ink)] [&_a]:break-all [&_a]:text-[var(--accent)] [&_a]:underline [&_h2]:mt-2 [&_h2]:font-medium [&_img]:my-2 [&_img]:max-h-80 [&_img]:max-w-full [&_img]:rounded-md [&_ol]:list-decimal [&_ol]:pl-5 [&_u]:underline [&_ul]:list-disc [&_ul]:pl-5 [&_[data-user-mention]]:rounded [&_[data-user-mention]]:bg-teal-100 [&_[data-user-mention]]:px-1 [&_[data-user-mention]]:font-medium [&_[data-user-mention]]:text-teal-900";

export function CommentBody({
  body,
  members,
}: {
  body: string;
  members: MentionableMember[];
}) {
  if (looksLikeHtml(body)) {
    return (
      <div
        className={`mt-2 ${RICH_CLASS}`}
        dangerouslySetInnerHTML={{ __html: sanitizeIntakeHtml(body) }}
      />
    );
  }

  return (
    <p className="mt-2 whitespace-pre-wrap break-words text-sm text-[var(--ink)]">
      {segmentComment(body, members).map((segment, index) =>
        segment.member ? (
          <span
            key={index}
            title={segment.member.display_name || segment.member.email}
            className="rounded bg-teal-100 px-1 font-medium text-teal-900"
          >
            @{segment.member.display_name?.trim() || segment.text.replace(/^@/, "")}
          </span>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </p>
  );
}
