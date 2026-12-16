import { isUuid } from "@/lib/tickets/options";

const MENTION_SPAN =
  /<span\b[^>]*\bdata-image-mention=["']([0-9a-f-]{36})["'][^>]*>([\s\S]*?)<\/span>/gi;

/** Text the person sees for an image tag in a description. */
export function imageMentionLabel(name: string): string {
  return `@${name}`;
}

export function normalizeImageName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

/** A name that can be stored on the attachment and chosen from the @ menu. */
export function imageNameProblem(name: string, others: readonly string[]): string | null {
  if (!name) return "Enter a name for this image.";
  if (name.length > 200) return "Image names can be at most 200 characters.";
  if (/[\u0000-\u001f\\/]/.test(name)) return "Image names cannot include slashes or line breaks.";
  const key = name.toLowerCase();
  if (others.some((other) => other.toLowerCase() === key)) {
    return "Another image on this ticket already has that name.";
  }
  return null;
}

/** Pick a file name that does not collide with images already on the ticket. */
export function uniqueImageName(preferred: string, taken: readonly string[]): string {
  const base = normalizeImageName(preferred).slice(0, 200) || "image";
  if (!imageNameProblem(base, taken)) return base;
  const dot = base.lastIndexOf(".");
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot) : "";
  for (let index = 2; index < 100; index += 1) {
    const suffix = `-${index}`;
    const candidate = `${stem.slice(0, 200 - suffix.length - ext.length)}${suffix}${ext}`;
    if (!imageNameProblem(candidate, taken)) return candidate;
  }
  return `image-${taken.length + 1}`.slice(0, 200);
}

export function filterImageChoices<T extends { name: string }>(
  choices: readonly T[],
  query: string,
): T[] {
  const needle = query.trim().toLowerCase();
  const matched = needle
    ? choices.filter((choice) => choice.name.toLowerCase().includes(needle))
    : [...choices];
  return matched.slice(0, 8);
}

/**
 * The @ query in the text before the caret.
 * "@" must start the text or follow whitespace, so an email address is left alone.
 */
export function mentionQueryBeforeCaret(textBeforeCaret: string): { query: string; at: number } | null {
  const match = /(?:^|[\s\u00a0])@([^\n@]*)$/.exec(textBeforeCaret);
  if (!match) return null;
  const query = match[1] ?? "";
  return { query, at: textBeforeCaret.length - query.length - 1 };
}

export function bringImageToFront<T extends { id: string }>(
  images: readonly T[],
  highlightedId: string | null,
): T[] {
  if (!highlightedId) return [...images];
  const index = images.findIndex((image) => image.id.toLowerCase() === highlightedId.toLowerCase());
  if (index <= 0) return [...images];
  return [images[index], ...images.slice(0, index), ...images.slice(index + 1)];
}

function escapeMention(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function mentionPattern(id: string): RegExp | null {
  if (!isUuid(id)) return null;
  return new RegExp(
    `<span\\b[^>]*\\bdata-image-mention=["']${id}["'][^>]*>[\\s\\S]*?</span>`,
    "gi",
  );
}

export function labelImageMention(html: string, id: string, name: string): string {
  const pattern = mentionPattern(id);
  if (!pattern) return html;
  const chip = `<span data-image-mention="${id.toLowerCase()}">@${escapeMention(name)}</span>`;
  return html.replace(pattern, chip);
}

export function removeImageMentions(html: string, id: string): string {
  const pattern = mentionPattern(id);
  if (!pattern) return html;
  return html.replace(pattern, "");
}

/** Point description tags at the saved attachment after a pending upload. */
export function retargetImageMention(html: string, fromId: string, toId: string): string {
  if (!isUuid(fromId) || !isUuid(toId)) return html;
  const pattern = new RegExp(
    `<span\\b[^>]*\\bdata-image-mention=["']${fromId}["'][^>]*>([\\s\\S]*?)</span>`,
    "gi",
  );
  const nextId = toId.toLowerCase();
  return html.replace(pattern, (_full, inner: string) => {
    return `<span data-image-mention="${nextId}">${inner}</span>`;
  });
}

/** Show each tag with the image's current name. Unknown ids keep their stored text. */
export function applyImageMentionLabels(
  html: string,
  names: Readonly<Record<string, string>>,
): string {
  return html.replace(MENTION_SPAN, (full, id: string) => {
    const name = names[id.toLowerCase()];
    if (!name) return full;
    return `<span data-image-mention="${id.toLowerCase()}">@${escapeMention(name)}</span>`;
  });
}
