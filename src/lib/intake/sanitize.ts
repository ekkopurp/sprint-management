const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "ul",
  "ol",
  "li",
  "h2",
  "h3",
  "a",
  "img",
  "div",
  "span",
]);

const IMAGE_MENTION_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VOID_TAGS = new Set(["br", "img"]);

function escapeText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function decodeBasic(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function safeHref(raw: string): string | null {
  const href = decodeBasic(raw).trim();
  if (/^(https?:\/\/|mailto:)/i.test(href) && !/[\s<>"']/.test(href)) {
    return href;
  }
  return null;
}

/** https images, or images this app serves for a ticket attachment. */
export function safeImageSrc(raw: string): string | null {
  const src = decodeBasic(raw).trim();
  if (/^https:\/\/[^\s<>"']+$/i.test(src)) return src;
  if (
    /^\/api\/ticket-images\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      src,
    )
  ) {
    return src;
  }
  return null;
}

/** Strip tags and decode entities so validation can inspect the visible text. */
export function htmlToPlainText(html: string): string {
  return decodeBasic(
    html
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\/\s*(p|div|h2|h3|li)\s*>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/\u00a0/g, " "),
  )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export function looksLikeHtml(value: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

/**
 * Allow a small set of formatting tags. Everything else is removed.
 * Anchor hrefs must be http(s) or mailto.
 */
export function sanitizeIntakeHtml(input: string): string {
  const withoutDangerous = input
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)[^>]*>/gi, "");

  let output = "";
  const pattern = /<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let imageMentions = 0;

  while ((match = pattern.exec(withoutDangerous))) {
    output += escapeText(decodeBasic(withoutDangerous.slice(lastIndex, match.index)));
    lastIndex = match.index + match[0].length;

    const tag = match[1].toLowerCase();
    const closing = match[0].startsWith("</");
    if (!ALLOWED_TAGS.has(tag)) continue;

    if (closing) {
      if (tag === "span") {
        if (imageMentions > 0) {
          output += "</span>";
          imageMentions -= 1;
        }
        continue;
      }
      if (!VOID_TAGS.has(tag)) output += `</${tag}>`;
      continue;
    }

    if (tag === "a") {
      const hrefMatch = /\bhref\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(match[2] ?? "");
      const href = hrefMatch ? safeHref(hrefMatch[2] ?? hrefMatch[3] ?? hrefMatch[4] ?? "") : null;
      output += href
        ? `<a href="${escapeText(href)}" rel="noopener noreferrer" target="_blank">`
        : "<a>";
      continue;
    }

    if (tag === "img") {
      const srcMatch = /\bsrc\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(match[2] ?? "");
      const src = srcMatch ? safeImageSrc(srcMatch[2] ?? srcMatch[3] ?? srcMatch[4] ?? "") : null;
      if (!src) continue;
      const altMatch = /\balt\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(match[2] ?? "");
      const alt = decodeBasic(altMatch?.[2] ?? altMatch?.[3] ?? altMatch?.[4] ?? "").slice(0, 200);
      output += `<img src="${escapeText(src)}" alt="${escapeText(alt)}">`;
      continue;
    }

    if (tag === "span") {
      const attrs = match[2] ?? "";
      const userMatch = /\bdata-user-mention\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
      const userId = decodeBasic(userMatch?.[2] ?? userMatch?.[3] ?? userMatch?.[4] ?? "").trim();
      if (IMAGE_MENTION_ID.test(userId)) {
        output += `<span data-user-mention="${userId.toLowerCase()}">`;
        imageMentions += 1;
        continue;
      }
      const idMatch = /\bdata-image-mention\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
      const id = decodeBasic(idMatch?.[2] ?? idMatch?.[3] ?? idMatch?.[4] ?? "").trim();
      if (!IMAGE_MENTION_ID.test(id)) continue;
      output += `<span data-image-mention="${id.toLowerCase()}">`;
      imageMentions += 1;
      continue;
    }

    output += VOID_TAGS.has(tag) ? `<${tag}>` : `<${tag}>`;
  }

  output += escapeText(decodeBasic(withoutDangerous.slice(lastIndex)));
  return output
    .trim()
    .replace(/<p>\s*(<strong>Add detail:<\/strong>)/gi, '<p class="text-red-700">$1');
}

export function escapeHtml(value: string): string {
  return escapeText(value);
}

/** Turn a plain-text addendum into safe HTML paragraphs. */
export function plainTextToHtml(value: string): string {
  return value
    .split(/\n{2,}/)
    .map((block) => `<p>${escapeText(block).replace(/\n/g, "<br>")}</p>`)
    .join("");
}
