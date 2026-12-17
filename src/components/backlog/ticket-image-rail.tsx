"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { HideImagesButton } from "@/components/backlog/ticket-image-layout";
import { inputClass, secondaryButtonClass } from "@/components/ui/styles";
import { imageAttachmentIds } from "@/lib/tickets/description-images";
import { bringImageToFront, normalizeImageName } from "@/lib/tickets/image-mentions";
import type { TicketAttachmentView } from "@/lib/actions/ticket-panel";

const MAX_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export function imageFileProblem(file: File): string | null {
  if (!IMAGE_TYPES.has(file.type)) return `${file.name} must be a JPEG, PNG, WebP, or GIF.`;
  if (file.size <= 0) return `${file.name} is empty.`;
  if (file.size > MAX_BYTES) return `${file.name} is larger than 10 MB.`;
  return null;
}

type RailImage = {
  id: string;
  name: string;
  url: string;
  pendingIndex?: number;
};

export function TicketImageRail({
  descriptionHtml,
  attachments,
  pendingFiles,
  canAdd,
  highlightedId = null,
  panelId,
  onHide,
  onAddFiles,
  onRemovePending,
  onRenameImage,
}: {
  descriptionHtml: string;
  attachments: TicketAttachmentView[];
  pendingFiles: { token: string; file: File; url: string }[];
  canAdd: boolean;
  /** Image to show first, with a highlighted border, while its tag is hovered. */
  highlightedId?: string | null;
  panelId?: string;
  onHide?: () => void;
  onAddFiles: (files: File[]) => void;
  onRemovePending: (index: number) => void;
  onRenameImage?: (imageId: string, name: string, pending: boolean) => Promise<string | null>;
}) {
  const [expanded, setExpanded] = useState<{ src: string; alt: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = pendingFiles;
  const inlineIds = new Set(imageAttachmentIds(descriptionHtml));
  const savedImages: RailImage[] = attachments
    .filter(
      (file) => file.mime_type.startsWith("image/") && file.url && !inlineIds.has(file.id.toLowerCase()),
    )
    .map((file) => ({ id: file.id, name: file.file_name, url: file.url ?? "" }));
  const pendingImages: RailImage[] = pending.map((item, index) => ({
    id: item.token,
    name: item.file.name,
    url: item.url,
    pendingIndex: index,
  }));
  const images = bringImageToFront([...savedImages, ...pendingImages], highlightedId);
  const otherFiles = attachments.filter((file) => !file.mime_type.startsWith("image/"));

  useEffect(() => {
    if (!highlightedId) return;
    document.getElementById(`ticket-image-${highlightedId}`)?.scrollIntoView({ block: "nearest" });
  }, [highlightedId]);

  return (
    <aside id={panelId} className="flex min-h-0 flex-col gap-3" aria-label="Ticket images">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-[var(--ink)]">Images</h2>
        <div className="flex items-center gap-2">
        {onHide && panelId ? <HideImagesButton panelId={panelId} onHide={onHide} /> : null}
        {canAdd ? (
          <label className={`${secondaryButtonClass} cursor-pointer px-2 py-1 text-xs`}>
            Add images
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              className="sr-only"
              onChange={(event) => {
                const picked = Array.from(event.target.files ?? []);
                event.target.value = "";
                const next: File[] = [];
                for (const file of picked) {
                  const problem = imageFileProblem(file);
                  if (problem) {
                    setError(problem);
                    return;
                  }
                  next.push(file);
                }
                setError(null);
                if (next.length) onAddFiles(next);
              }}
            />
          </label>
        ) : null}
        </div>
      </div>
      <p className="text-xs text-[var(--muted)]">
        Images added here stay beside the description. Rename one, then type @ in the description to tag it.
        Hovering that tag moves the image to the top of this list and outlines it. Use Image in the description
        editor to place a picture in the text instead.
      </p>
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {images.length === 0 && pending.length === 0 ? (
        <p className="rounded-md border border-dashed border-[var(--border)] px-3 py-8 text-center text-sm text-[var(--muted)]">
          No attached images yet.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3">
          {images.map((file) => {
            const highlighted = highlightedId?.toLowerCase() === file.id.toLowerCase();
            return (
              <li key={file.id} id={`ticket-image-${file.id}`}>
                <button
                  type="button"
                  className={`block w-full overflow-hidden rounded-md border bg-[var(--surface)] ${
                    highlighted
                      ? "border-[#ffbf1a] ring-[6px] ring-[#ffbf1a] ring-offset-2 ring-offset-white"
                      : "border-[var(--border)]"
                  }`}
                  onClick={() => setExpanded({ src: file.url, alt: file.name })}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={file.url} alt={file.name} className="h-auto w-full" />
                </button>
                <ImageNameRow
                  name={file.name}
                  canRename={canAdd && Boolean(onRenameImage)}
                  onRename={(name) => onRenameImage?.(file.id, name, file.pendingIndex != null) ?? null}
                  extra={
                    file.pendingIndex != null && canAdd ? (
                      <button
                        type="button"
                        className="text-xs text-[var(--muted)] underline"
                        onClick={() => onRemovePending(file.pendingIndex ?? 0)}
                      >
                        Remove
                      </button>
                    ) : null
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
      {otherFiles.length ? (
        <div>
          <h3 className="text-xs font-medium text-[var(--muted)]">Other files</h3>
          <ul className="mt-1 flex flex-col gap-1 text-sm">
            {otherFiles.map((file) => (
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
        </div>
      ) : null}
      {expanded ? <ImageLightbox src={expanded.src} alt={expanded.alt} onClose={() => setExpanded(null)} /> : null}
    </aside>
  );
}

function ImageNameRow({
  name,
  canRename,
  onRename,
  extra,
}: {
  name: string;
  canRename: boolean;
  onRename: (name: string) => Promise<string | null> | string | null;
  extra?: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    const next = normalizeImageName(draft);
    if (next === name) {
      setEditing(false);
      setError(null);
      return;
    }
    setSaving(true);
    const problem = await onRename(next);
    setSaving(false);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setEditing(false);
  }

  if (!canRename) {
    return <p className="mt-1 truncate text-xs text-[var(--muted)]">{name}</p>;
  }

  if (!editing) {
    return (
      <div className="mt-1 flex items-center justify-between gap-2">
        <p className="truncate text-xs text-[var(--muted)]">{name}</p>
        <span className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            className="text-xs text-[var(--accent)] underline"
            onClick={() => {
              setDraft(name);
              setError(null);
              setEditing(true);
            }}
          >
            Rename
          </button>
          {extra}
        </span>
      </div>
    );
  }

  return (
    <div className="mt-1 flex flex-col gap-1">
      <label className="text-xs font-medium text-[var(--ink)]">
        Image name
        <input
          value={draft}
          maxLength={200}
          autoFocus
          className={`${inputClass} mt-1 w-full py-1 text-xs`}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void save();
            }
            if (event.key === "Escape") {
              event.preventDefault();
              setDraft(name);
              setError(null);
              setEditing(false);
            }
          }}
        />
      </label>
      {error ? (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <button type="button" className={`${secondaryButtonClass} px-2 py-1 text-xs`} disabled={saving} onClick={() => void save()}>
          {saving ? "Saving…" : "Save name"}
        </button>
        <button
          type="button"
          className="text-xs text-[var(--muted)] underline"
          disabled={saving}
          onClick={() => {
            setDraft(name);
            setError(null);
            setEditing(false);
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function ImageLightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4">
      <button type="button" aria-label="Close image" className="absolute inset-0" onClick={onClose} />
      <div className="relative z-10 flex max-h-full max-w-5xl flex-col items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} className="max-h-[85vh] max-w-full object-contain" />
        <button type="button" className={`${secondaryButtonClass} bg-white`} onClick={onClose}>
          Close
        </button>
      </div>
    </div>,
    document.body,
  );
}
