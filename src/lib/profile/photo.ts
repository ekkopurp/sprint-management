import { friendlyError } from "@/lib/actions/errors";

/** Matches the avatars bucket limit. Kept under the server-action body cap. */
export const PROFILE_PHOTO_MAX_BYTES = 2 * 1024 * 1024;

const EXTENSIONS = new Map<string, string>([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
]);

/** Shown on the form before a photo is sent, and again inside the action. */
export function profilePhotoError(file: { size: number; type: string }): string | null {
  if (file.size <= 0) return "Choose a photo to upload.";
  if (file.size > PROFILE_PHOTO_MAX_BYTES) return "Photos can be at most 2 MB.";
  if (!EXTENSIONS.has(file.type)) return "Use a JPEG, PNG, WebP, or GIF image.";
  return null;
}

export function profilePhotoExtension(type: string): string | null {
  return EXTENSIONS.get(type) ?? null;
}

/** Cache-busting query from the form. Digits only, so it cannot change the storage path. */
export function profilePhotoVersion(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 16);
  return digits || "1";
}

/** Storage and database failures, in the same voice as the form's own checks. */
export function profilePhotoFailure(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("body exceeded") || lower.includes("maximum allowed size") || lower.includes("payload too large")) {
    return "Photos can be at most 2 MB.";
  }
  if (lower.includes("bucket not found")) {
    return "Profile photo storage is not set up yet. Ask an admin to finish that setup.";
  }
  if (lower.includes("mime")) {
    return "Use a JPEG, PNG, WebP, or GIF image.";
  }
  return friendlyError(message);
}
