const TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
