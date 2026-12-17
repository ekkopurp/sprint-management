import { imageAttachmentIds } from "@/lib/tickets/description-images";

type GalleryFile = {
  id: string;
  mime_type: string;
  url?: string | null;
};

/**
 * Images that belong in the side gallery. Pictures already placed in the
 * description stay in the text, so they do not keep the gallery open.
 */
export function sideGalleryImageCount(
  descriptionHtml: string,
  attachments: readonly GalleryFile[],
  pendingCount: number,
): number {
  const inline = new Set(imageAttachmentIds(descriptionHtml));
  const saved = attachments.filter(
    (file) =>
      file.mime_type.startsWith("image/") &&
      Boolean(file.url) &&
      !inline.has(file.id.toLowerCase()),
  ).length;
  return saved + Math.max(0, pendingCount);
}
