import { createAdminClient } from "@/lib/supabase/admin";
import { htmlToPlainText, sanitizeIntakeHtml } from "@/lib/intake/sanitize";
import { validateAttachment } from "@/lib/intake/validate";
import {
  isPendingImageToken,
  replacePendingImage,
  stripPendingImages,
  takeEmbeddedDataImages,
  type EmbeddedImage,
} from "@/lib/tickets/description-images";
import { retargetImageMention } from "@/lib/tickets/image-mentions";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80) || "image";
}

export function prepareDescription(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const safe = sanitizeIntakeHtml(raw);
  if (!safe) return null;
  if (!htmlToPlainText(safe) && !/<img\b/i.test(safe)) return null;
  return safe;
}

function imageProblem(file: File): string | null {
  if (!IMAGE_TYPES.has(file.type)) {
    return `${file.name || "That file"} must be a JPEG, PNG, WebP, or GIF.`;
  }
  return validateAttachment(file);
}

function filesNamed(formData: FormData, key: string): File[] {
  return formData
    .getAll(key)
    .filter((item): item is File => item instanceof File && item.size > 0);
}

async function uploadOne(
  admin: ReturnType<typeof createAdminClient>,
  ticketId: string,
  file: File,
  inGallery: boolean,
): Promise<string | null> {
  const path = `${ticketId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
  const { error: uploadError } = await admin.storage
    .from("ticket-attachments")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (uploadError) return null;

  const { data, error } = await admin
    .from("ticket_attachments")
    .insert({
      ticket_id: ticketId,
      storage_path: path,
      file_name: file.name.slice(0, 200) || "image",
      mime_type: file.type,
      byte_size: file.size,
      in_gallery: inGallery,
    })
    .select("id")
    .single();
  if (error || !data) {
    await admin.storage.from("ticket-attachments").remove([path]);
    return null;
  }
  return data.id as string;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

async function uploadEmbeddedImages(
  admin: ReturnType<typeof createAdminClient>,
  ticketId: string,
  images: EmbeddedImage[],
  html: string,
  warnings: string[],
  inGallery: boolean,
): Promise<string> {
  let next = html;
  for (const image of images) {
    if (image.bytes.byteLength <= 0) {
      warnings.push("A pasted image was empty.");
      continue;
    }
    if (image.bytes.byteLength > MAX_IMAGE_BYTES) {
      warnings.push("Each pasted image can be at most 10 MB.");
      continue;
    }
    const file = new File([new Uint8Array(image.bytes)], image.name, { type: image.type });
    const id = await uploadOne(admin, ticketId, file, inGallery);
    if (!id) {
      warnings.push("A pasted image could not be saved.");
      continue;
    }
    next = replacePendingImage(next, image.token, id);
  }
  return next;
}

/**
 * Uploads inline description images and side-rail attachments, then returns
 * description HTML that is safe to store.
 */
export async function finalizeTicketMedia(options: {
  ticketId: string;
  description: string | null;
  formData: FormData;
  /** Comment images stay in the comment and are left out of the ticket image column. */
  inGallery?: boolean;
}): Promise<{ description: string | null; warning: string | null }> {
  const raw = options.description ?? "";
  const embedded = takeEmbeddedDataImages(raw);
  const tokens = options.formData.getAll("inline_tokens").map(String);
  const inlineFiles = filesNamed(options.formData, "inline_images");
  const attachments = filesNamed(options.formData, "attachments");
  const attachmentTokens = options.formData.getAll("attachment_tokens").map(String);

  if (!tokens.length && !attachments.length && !embedded.images.length) {
    return { description: prepareDescription(embedded.html), warning: null };
  }

  let html = embedded.html;
  const warnings: string[] = [];
  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return {
      description: prepareDescription(stripPendingImages(html)),
      warning: "Images could not be saved. The ticket text was saved without them.",
    };
  }

  const inGallery = options.inGallery !== false;
  html = await uploadEmbeddedImages(admin, options.ticketId, embedded.images, html, warnings, inGallery);

  const count = Math.max(tokens.length, inlineFiles.length);
  for (let index = 0; index < count; index += 1) {
    const token = tokens[index] ?? "";
    const file = inlineFiles[index];
    if (!file || !isPendingImageToken(token)) continue;
    const problem = imageProblem(file);
    if (problem) {
      warnings.push(problem);
      continue;
    }
    const id = await uploadOne(admin, options.ticketId, file, inGallery);
    if (!id) {
      warnings.push(`${file.name || "An image"} could not be uploaded.`);
      continue;
    }
    html = replacePendingImage(html, token, id);
  }

  html = stripPendingImages(html);

  for (let index = 0; index < attachments.length; index += 1) {
    const file = attachments[index];
    const problem = imageProblem(file);
    if (problem) {
      warnings.push(problem);
      continue;
    }
    const id = await uploadOne(admin, options.ticketId, file, true);
    if (!id) {
      warnings.push(`${file.name || "An image"} could not be uploaded.`);
      continue;
    }
    html = retargetImageMention(html, attachmentTokens[index] ?? "", id);
  }

  return {
    description: prepareDescription(html),
    warning: warnings[0] ?? null,
  };
}
