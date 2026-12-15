"use server";

import { revalidatePath } from "next/cache";
import { requireUser, str } from "@/lib/actions/guards";
import {
  profilePhotoError,
  profilePhotoExtension,
  profilePhotoFailure,
  profilePhotoVersion,
} from "@/lib/profile/photo";
import type { ActionState } from "@/types/app";

function isRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String((error as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}

/** Upload or replace the signed-in user's profile photo; stores public URL on profiles.avatar_url. */
export async function uploadProfilePhotoAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const file = formData.get("photo");
  if (!(file instanceof File)) return { error: "Choose a photo to upload." };
  const problem = profilePhotoError(file);
  if (problem) return { error: problem };
  const ext = profilePhotoExtension(file.type);
  if (!ext) return { error: "Use a JPEG, PNG, WebP, or GIF image." };

  const path = `${user.id}/avatar.${ext}`;
  try {
    const { error: uploadError } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true, contentType: file.type, cacheControl: "3600" });
    if (uploadError) return { error: profilePhotoFailure(uploadError.message) };

    const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
    const avatarUrl = `${pub.publicUrl}?v=${profilePhotoVersion(str(formData, "version"))}`;

    const { error } = await supabase
      .from("profiles")
      .update({ avatar_url: avatarUrl })
      .eq("id", user.id);
    if (error) return { error: profilePhotoFailure(error.message) };
  } catch (error) {
    if (isRedirect(error)) throw error;
    const message = error instanceof Error ? error.message : "The photo could not be uploaded.";
    return { error: profilePhotoFailure(message) };
  }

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
    if (removeError) return { error: profilePhotoFailure(removeError.message) };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ avatar_url: null })
    .eq("id", user.id);
  if (error) return { error: profilePhotoFailure(error.message) };

  revalidatePath("/", "layout");
  return { success: "Profile photo removed." };
}
