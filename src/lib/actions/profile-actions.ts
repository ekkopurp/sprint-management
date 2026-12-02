"use server";

import { revalidatePath } from "next/cache";
import { friendlyError } from "@/lib/actions/errors";
import { requireUser } from "@/lib/actions/guards";
import type { ActionState } from "@/types/app";

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function extFor(type: string): string | null {
  switch (type) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    default:
      return null;
  }
}

/** Upload or replace the signed-in user's profile photo; stores public URL on profiles.avatar_url. */
export async function uploadProfilePhotoAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a photo to upload." };
  }
  if (!ALLOWED.has(file.type)) {
    return { error: "Use a JPEG, PNG, WebP, or GIF image." };
  }
  if (file.size > MAX_BYTES) {
    return { error: "Photos can be at most 2 MB." };
  }
  const ext = extFor(file.type);
  if (!ext) return { error: "Use a JPEG, PNG, WebP, or GIF image." };

  const path = `${user.id}/avatar.${ext}`;
  const { error: uploadError } = await supabase.storage
    .from("avatars")
    .upload(path, file, { upsert: true, contentType: file.type, cacheControl: "3600" });
  if (uploadError) return { error: friendlyError(uploadError.message) };

  const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
  const avatarUrl = `${pub.publicUrl}?v=${Date.now()}`;

  const { error } = await supabase
    .from("profiles")
    .update({ avatar_url: avatarUrl })
    .eq("id", user.id);
  if (error) return { error: friendlyError(error.message) };

  revalidatePath("/", "layout");
  return { success: "Profile photo updated." };
}

/** Remove the signed-in user's profile photo (chips fall back to initials). */
export async function removeProfilePhotoAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  void formData;
  const { supabase, user } = await requireUser();

  const { data: files } = await supabase.storage.from("avatars").list(user.id);
  if (files?.length) {
    const paths = files.map((f) => `${user.id}/${f.name}`);
    const { error: removeError } = await supabase.storage.from("avatars").remove(paths);
    if (removeError) return { error: friendlyError(removeError.message) };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ avatar_url: null })
    .eq("id", user.id);
  if (error) return { error: friendlyError(error.message) };

  revalidatePath("/", "layout");
  return { success: "Profile photo removed." };
}
