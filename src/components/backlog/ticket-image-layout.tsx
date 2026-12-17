"use client";

import { useState, type ReactNode } from "react";

function panelIdFor(scopeId: string) {
  return `ticket-image-panel-${scopeId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

export function TicketImageLayout({
  scopeId,
  hasImages,
  galleryReady = true,
  fillHeight = false,
  content,
  rail,
}: {
  scopeId: string;
  hasImages: boolean;
  /** False while attachments are still loading, so the column does not flash closed. */
  galleryReady?: boolean;
  fillHeight?: boolean;
  content: ReactNode;
  rail: (panel: { id: string; onHide: () => void }) => ReactNode;
}) {
  const [choice, setChoice] = useState<{ scopeId: string; open: boolean } | null>(null);
  const open = galleryReady && (choice?.scopeId === scopeId ? choice.open : hasImages);
  const panelId = panelIdFor(scopeId);
  const columns = !galleryReady
    ? ""
    : open
      ? "lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)]"
      : "lg:grid-cols-[minmax(0,1fr)_2.75rem]";

  return (
    <div
      className={`grid gap-6 ${columns} ${fillHeight ? "min-h-0 flex-1" : "items-start"}`}
    >
      {content}
      {galleryReady && open ? (
        rail({
          id: panelId,
          onHide: () => setChoice({ scopeId, open: false }),
        })
      ) : galleryReady ? (
        <div className="flex justify-end lg:justify-stretch">
          <button
            type="button"
            aria-expanded={false}
            aria-controls={panelId}
            onClick={() => setChoice({ scopeId, open: true })}
            className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[var(--border)] bg-white px-3 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-2)] lg:h-auto lg:min-h-36 lg:w-11 lg:flex-col lg:justify-start lg:px-1 lg:py-3"
          >
            <Chevron direction="left" />
            <span className="lg:[writing-mode:vertical-rl]">Images</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Chevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
      {direction === "left" ? <path d="M15 6 9 12l6 6" /> : <path d="m9 6 6 6-6 6" />}
    </svg>
  );
}

export function HideImagesButton({ panelId, onHide }: { panelId: string; onHide: () => void }) {
  return (
    <button
      type="button"
      aria-expanded
      aria-controls={panelId}
      onClick={onHide}
      className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-white px-2 py-1 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-2)]"
    >
      Hide
      <Chevron direction="right" />
    </button>
  );
}
