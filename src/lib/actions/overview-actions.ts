"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireUser, str } from "@/lib/actions/guards";
import {
  addIdToList,
  dismissedCookieName,
  parseIdList,
  reactedCookieName,
} from "@/lib/overview/dashboard";
import { commentMentionsUser } from "@/lib/overview/data";
import { getWorkspaceAccess } from "@/lib/workspaces/data";
import { isUuid } from "@/lib/tickets/options";
import type { ActionState } from "@/types/app";

const COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
  secure: process.env.NODE_ENV === "production",
};

async function rememberId(cookieName: string, commentId: string) {
  const store = await cookies();
  const next = addIdToList(parseIdList(store.get(cookieName)?.value), commentId);
  store.set(cookieName, next.join(","), COOKIE_OPTIONS);
}

async function guardMention(formData: FormData) {
  const { user } = await requireUser();
  const slug = str(formData, "workspace_slug");
  const commentId = str(formData, "comment_id");
  const workspace = await getWorkspaceAccess(slug);
  if (!workspace) return { error: "Workspace not found." as const };
  if (!isUuid(commentId)) return { error: "That comment was not found." as const };
  const mentioned = await commentMentionsUser(commentId, user.id, workspace.id);
  if (!mentioned) return { error: "That comment was not found." as const };
  return { user, workspace, commentId };
}

/** Hide one open mention from this user's overview. */
export async function dismissOverviewCommentAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await guardMention(formData);
  if ("error" in guard) return { error: guard.error };

  await rememberId(dismissedCookieName(guard.user.id), guard.commentId);
  revalidatePath(`/w/${guard.workspace.slug}`);
  return { success: "Comment dismissed." };
}

/** Record a reaction from the mentioned user so the comment leaves Open Comments. */
export async function reactToOverviewCommentAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await guardMention(formData);
  if ("error" in guard) return { error: guard.error };

  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("comment_reactions").insert({
    comment_id: guard.commentId,
    user_id: user.id,
    emoji: "👀",
  });

  // The reactions table is optional until its migration is applied.
  if (error) {
    await rememberId(reactedCookieName(user.id), guard.commentId);
  }

  revalidatePath(`/w/${guard.workspace.slug}`, "layout");
  return { success: "Reaction saved." };
}
