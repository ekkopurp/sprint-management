"use client";

import { useEffect, useRef } from "react";
import { looksLikeHtml, sanitizeIntakeHtml } from "@/lib/intake/sanitize";
import { applyImageMentionLabels } from "@/lib/tickets/image-mentions";

const MENTION_CLASS =
  "[&_[data-image-mention]]:cursor-default [&_[data-image-mention]]:rounded [&_[data-image-mention]]:bg-[var(--surface-2)] [&_[data-image-mention]]:px-1 [&_[data-image-mention]]:font-medium [&_[data-image-mention]]:text-[var(--accent)]";

function mentionIdFromTarget(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  return target.closest("[data-image-mention]")?.getAttribute("data-image-mention") ?? null;
}

export function TicketDescription({
  description,
  imageNames,
  onImageHover,
}: {
  description: string | null;
  /** Current names for image tags, keyed by attachment id. */
  imageNames?: Readonly<Record<string, string>>;
  onImageHover?: (imageId: string | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const html = description && looksLikeHtml(description)
    ? applyImageMentionLabels(sanitizeIntakeHtml(description), imageNames ?? {})
    : "";

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    for (const node of root.querySelectorAll("[data-image-mention]")) {
      if (node instanceof HTMLElement) node.tabIndex = 0;
    }
  }, [html]);

  if (!description) {
    return <span className="text-[var(--muted)]">No description.</span>;
  }
  if (!looksLikeHtml(description)) {
    return <span className="whitespace-pre-wrap break-words">{description}</span>;
  }
  return (
    <div
      ref={ref}
      className={`break-words text-[var(--ink)] [&_a]:break-all [&_a]:text-[var(--accent)] [&_a]:underline [&_h2]:mt-2 [&_h2]:font-medium [&_h3]:mt-2 [&_h3]:font-medium [&_img]:my-2 [&_img]:max-h-80 [&_img]:max-w-full [&_img]:rounded-md [&_ol]:list-decimal [&_ol]:pl-5 [&_u]:underline [&_ul]:list-disc [&_ul]:pl-5 ${MENTION_CLASS}`}
      dangerouslySetInnerHTML={{ __html: html }}
      onMouseOver={(event) => {
        const id = mentionIdFromTarget(event.target);
        if (id) onImageHover?.(id);
      }}
      onFocus={(event) => {
        const id = mentionIdFromTarget(event.target);
        if (id) onImageHover?.(id);
      }}
    />
  );
}
