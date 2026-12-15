import { htmlToPlainText } from "@/lib/intake/sanitize";

const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DATA_IMAGE_SOURCE =
  "<img\\b[^>]*\\bsrc\\s*=\\s*([\"'])data:image\\/(png|jpeg|jpg|webp|gif);base64,([a-z0-9+/=\\s]+)\\1[^>]*>";

export type EmbeddedImage = {
  token: string;
  name: string;
  type: string;
  bytes: Uint8Array;
};

/** Visible writing only. Image tags and pasted image data are left out. */
export function descriptionTextLength(value: string): number {
  const withoutImages = value
    .replace(/<img\b[^>]*>/gi, " ")
    .replace(/data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=\s]+/gi, "");
  return htmlToPlainText(withoutImages).length;
}

/**
 * Pull pasted screenshots out of description HTML so they can be stored as
 * attachments. Each image is replaced with a pending tag the uploader fills in.
 */
export function takeEmbeddedDataImages(html: string): { html: string; images: EmbeddedImage[] } {
  const images: EmbeddedImage[] = [];
  const next = html.replace(new RegExp(DATA_IMAGE_SOURCE, "gi"), (_tag, _quote, subtype: string, b64: string) => {
    const normalized = subtype.toLowerCase() === "jpg" ? "jpeg" : subtype.toLowerCase();
    let bytes: Uint8Array;
    try {
      const clean = b64.replace(/\s/g, "");
      const binary = atob(clean);
      bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    } catch {
      return "";
    }
    const token = crypto.randomUUID();
    const ext = normalized === "jpeg" ? "jpg" : normalized;
    images.push({
      token,
      name: `pasted-image.${ext}`,
      type: `image/${normalized}`,
      bytes,
    });
    return `<img src="" data-pending-image="${token}" alt="">`;
  });
  return { html: next, images };
}

export function isPendingImageToken(value: string): boolean {
  return TOKEN.test(value);
}

/** Attachment ids already embedded in a description. Those stay inline, not in the side gallery. */
export function imageAttachmentIds(html: string): string[] {
  const ids: string[] = [];
  const pattern =
    /\/api\/ticket-images\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    ids.push(match[1].toLowerCase());
  }
  return ids;
}

export function replacePendingImage(html: string, token: string, attachmentId: string): string {
  if (!isPendingImageToken(token) || !isPendingImageToken(attachmentId)) return html;
  const pattern = new RegExp(
    `<img\\b[^>]*data-pending-image=["']${token}["'][^>]*>`,
    "i",
  );
  return html.replace(
    pattern,
    `<img src="/api/ticket-images/${attachmentId}" alt="">`,
  );
}

/** Drop images that were never uploaded so blob: URLs are not stored. */
export function stripPendingImages(html: string): string {
  return html.replace(/<img\b[^>]*data-pending-image=["'][^"']+["'][^>]*>/gi, "");
}
