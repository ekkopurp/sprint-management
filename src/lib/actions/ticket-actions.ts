"use server";

import { revalidatePath } from "next/cache";
import { friendlyError } from "@/lib/actions/errors";
import { requireTicketEditor, str } from "@/lib/actions/guards";
import { isUuid } from "@/lib/tickets/options";
import {
  ASSIGNEES_SAVE_WARNING,
  isTicketAssigneesUnavailableError,
} from "@/lib/tickets/assignees";
import {
  TAGS_SAVE_WARNING,
  isTagColor,
  isTagsUnavailableError,
  nextTagColor,
  type NewTagInput,
} from "@/lib/tickets/tags";
import { createAdminClient } from "@/lib/supabase/admin";
import { finalizeTicketMedia, prepareDescription, } from "@/lib/tickets/attachments";
import { stripPendingImages } from "@/lib/tickets/description-images";
import { imageNameProblem, labelImageMention, normalizeImageName } from "@/lib/tickets/image-mentions";
import {
  SPRINT_GROUPS_SAVE_WARNING,
  isSprintGroupsUnavailableError,
} from "@/lib/sprint-groups/rules";
import { parseShortName, parseTicketInput } from "@/lib/tickets/validate";
import { flushTicketNotifications } from "@/lib/intake/notifications";
import type { ActionState } from "@/types/app";

type Editor = Extract<
  Awaited<ReturnType<typeof requireTicketEditor>>,
  { supabase: unknown }
>;

function refresh(slug: string) {
  revalidatePath(`/w/${slug}`, "layout");
}

/**
 * Makes the ticket's tags exactly the selected ids + newly created name/color tags.
 * Creates missing tags (case-insensitive name match), links, then unlinks removed ones.
 */
async function syncTicketTags(
  guard: Editor,
  ticketId: string,
  tagIds: string[],
  newTags: NewTagInput[],
): Promise<string | null> {
  const { supabase, workspace } = guard;

  const { data: existing, error: tagsError } = await supabase
    .from("tags")
    .select("id, name, color")
    .eq("workspace_id", workspace.id);
  if (tagsError) {
    return isTagsUnavailableError(tagsError.message)
      ? TAGS_SAVE_WARNING
      : friendlyError(tagsError.message);
  }

  const byId = new Map((existing ?? []).map((t) => [t.id as string, t]));
  const byName = new Map(
    (existing ?? []).map((t) => [String(t.name).toLowerCase(), t.id as string]),
  );

  const wantedIds: string[] = [];
  const seen = new Set<string>();

  for (const id of tagIds) {
    if (!byId.has(id)) return "Choose a tag from this workspace.";
    if (seen.has(id)) continue;
    seen.add(id);
    wantedIds.push(id);
  }

  for (const [index, draft] of newTags.entries()) {
    let id = byName.get(draft.name.toLowerCase());
    if (!id) {
      const color = isTagColor(draft.color) ? draft.color : nextTagColor(index);
      const { data: created, error } = await supabase
        .from("tags")
        .insert({ workspace_id: workspace.id, name: draft.name, color })
        .select("id")
        .single();
      if (error) {
        if (isTagsUnavailableError(error.message)) return TAGS_SAVE_WARNING;
        // Someone created the same tag a moment ago: read it back.
        const { data: again } = await supabase
          .from("tags")
          .select("id")
          .eq("workspace_id", workspace.id)
          .ilike("name", draft.name.replace(/[\\%_]/g, "\\$&"))
          .maybeSingle();
        if (!again) return friendlyError(error.message);
        id = again.id as string;
      } else {
        id = created.id as string;
      }
      byName.set(draft.name.toLowerCase(), id);
    }
    if (seen.has(id)) continue;
    seen.add(id);
    wantedIds.push(id);
  }

  const { data: current, error: currentError } = await supabase
    .from("ticket_tags")
    .select("tag_id")
    .eq("ticket_id", ticketId);
  if (currentError) {
    return isTagsUnavailableError(currentError.message)
      ? TAGS_SAVE_WARNING
      : friendlyError(currentError.message);
  }

  const currentIds = new Set((current ?? []).map((row) => row.tag_id as string));
  const toAdd = wantedIds.filter((id) => !currentIds.has(id));
  const toRemove = [...currentIds].filter((id) => !wantedIds.includes(id));

  if (toAdd.length) {
    const { error } = await supabase
      .from("ticket_tags")
      .insert(toAdd.map((tag_id) => ({ ticket_id: ticketId, tag_id })));
    if (error) {
      return isTagsUnavailableError(error.message)
        ? TAGS_SAVE_WARNING
        : friendlyError(error.message);
    }
  }
  if (toRemove.length) {
    const { error } = await supabase
      .from("ticket_tags")
      .delete()
      .eq("ticket_id", ticketId)
      .in("tag_id", toRemove);
    if (error) {
      return isTagsUnavailableError(error.message)
        ? TAGS_SAVE_WARNING
        : friendlyError(error.message);
    }
  }
  return null;
}

/** Makes the ticket's sprint groups exactly `groupIds` (empty = no group). */
async function syncTicketSprintGroups(
  guard: Editor,
  ticketId: string,
  groupIds: string[],
): Promise<string | null> {
  const { supabase, workspace } = guard;

  if (groupIds.length) {
    const { data: groups, error: groupsError } = await supabase
      .from("sprint_groups")
      .select("id")
      .eq("workspace_id", workspace.id)
      .in("id", groupIds);
    if (groupsError) {
      return isSprintGroupsUnavailableError(groupsError.message)
        ? SPRINT_GROUPS_SAVE_WARNING
        : friendlyError(groupsError.message);
    }
    const allowed = new Set((groups ?? []).map((group) => group.id as string));
    if (groupIds.some((id) => !allowed.has(id))) {
      return "Choose a sprint group from this workspace.";
    }
  }

  const { data: current, error: currentError } = await supabase
    .from("ticket_sprint_groups")
    .select("sprint_group_id")
    .eq("ticket_id", ticketId);
  if (currentError) {
    if (!groupIds.length && isSprintGroupsUnavailableError(currentError.message)) return null;
    return isSprintGroupsUnavailableError(currentError.message)
      ? SPRINT_GROUPS_SAVE_WARNING
      : friendlyError(currentError.message);
  }

  const currentIds = new Set((current ?? []).map((row) => row.sprint_group_id as string));
  const wanted = [...new Set(groupIds)];
  const toAdd = wanted.filter((id) => !currentIds.has(id));
  const toRemove = [...currentIds].filter((id) => !wanted.includes(id));

  if (toAdd.length) {
    const { error } = await supabase
      .from("ticket_sprint_groups")
      .insert(toAdd.map((sprint_group_id) => ({ ticket_id: ticketId, sprint_group_id })));
    if (error) {
      return isSprintGroupsUnavailableError(error.message)
        ? SPRINT_GROUPS_SAVE_WARNING
        : friendlyError(error.message);
    }
  }
  if (toRemove.length) {
    const { error } = await supabase
      .from("ticket_sprint_groups")
      .delete()
      .eq("ticket_id", ticketId)
      .in("sprint_group_id", toRemove);
    if (error) {
      return isSprintGroupsUnavailableError(error.message)
        ? SPRINT_GROUPS_SAVE_WARNING
        : friendlyError(error.message);
    }
  }
  return null;
}

/** Makes the ticket's assignees exactly `userIds` (empty = unassigned). */
async function syncTicketAssignees(
  guard: Editor,
  ticketId: string,
  userIds: string[],
): Promise<string | null> {
  const { supabase, workspace } = guard;

  // Only workspace members may be assigned.
  if (userIds.length) {
    const { data: members, error: membersError } = await supabase
      .from("workspace_members")
      .select("user_id")
      .eq("workspace_id", workspace.id)
      .in("user_id", userIds);
    if (membersError) return friendlyError(membersError.message);
    const allowed = new Set((members ?? []).map((m) => m.user_id as string));
    if (userIds.some((id) => !allowed.has(id))) {
      return "Every assignee must be a member of this workspace.";
    }
  }

  const { data: current, error: currentError } = await supabase
    .from("ticket_assignees")
    .select("user_id")
    .eq("ticket_id", ticketId);
  if (currentError) {
    // Empty assignee list needs no writes; missing table is fine for unassigned tickets.
    if (!userIds.length && isTicketAssigneesUnavailableError(currentError.message)) {
      return null;
    }
    if (isTicketAssigneesUnavailableError(currentError.message)) {
      return ASSIGNEES_SAVE_WARNING;
    }
    return friendlyError(currentError.message);
  }

  const currentIds = new Set((current ?? []).map((row) => row.user_id as string));
  const wanted = [...new Set(userIds)];
  const toAdd = wanted.filter((id) => !currentIds.has(id));
  const toRemove = [...currentIds].filter((id) => !wanted.includes(id));

  if (toAdd.length) {
    const { error } = await supabase
      .from("ticket_assignees")
      .insert(toAdd.map((user_id) => ({ ticket_id: ticketId, user_id })));
    if (error) {
      return isTicketAssigneesUnavailableError(error.message)
        ? ASSIGNEES_SAVE_WARNING
        : friendlyError(error.message);
    }
  }
  if (toRemove.length) {
    const { error } = await supabase
      .from("ticket_assignees")
      .delete()
      .eq("ticket_id", ticketId)
      .in("user_id", toRemove);
    if (error) {
      return isTicketAssigneesUnavailableError(error.message)
        ? ASSIGNEES_SAVE_WARNING
        : friendlyError(error.message);
    }
  }
  return null;
}

function joinWarnings(...parts: Array<string | null | undefined>): string | undefined {
  const text = parts.filter(Boolean).join(" ");
  return text || undefined;
}

function formGetters(formData: FormData) {
  return {
    get: (key: string) => str(formData, key),
    getAll: (key: string) => formData.getAll(key).map(String),
  };
}

export async function createTicketAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireTicketEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const { get, getAll } = formGetters(formData);
  const parsed = parseTicketInput(get, getAll);
  if (!parsed.ok) return { error: parsed.error };
  const { tagIds, newTags, assignee_ids, sprintGroupIds, ...fields } = parsed.value;

  // New tickets start in the first board stage (To Do by default).
  const { data: stage } = await guard.supabase
    .from("kanban_stages")
    .select("id")
    .eq("workspace_id", guard.workspace.id)
    .order("position")
    .limit(1)
    .maybeSingle();
  if (!stage) return { error: "This workspace has no board stages yet." };

  const initialDescription = prepareDescription(stripPendingImages(fields.description ?? ""));
  const { data: ticket, error } = await guard.supabase
    .from("tickets")
    .insert({
      ...fields,
      description: initialDescription,
      assignee_id: null,
      workspace_id: guard.workspace.id,
      stage_id: stage.id,
      reporter_id: guard.user.id,
    })
    .select("id, number")
    .single();
  if (error) return { error: friendlyError(error.message) };

  const media = await finalizeTicketMedia({
    ticketId: ticket.id as string,
    description: fields.description,
    formData,
  });
  if ((media.description ?? null) !== (initialDescription ?? null)) {
    await guard.supabase
      .from("tickets")
      .update({ description: media.description })
      .eq("id", ticket.id)
      .eq("workspace_id", guard.workspace.id);
  }

  const tagError = await syncTicketTags(guard, ticket.id as string, tagIds, newTags);
  const assigneeError = await syncTicketAssignees(
    guard,
    ticket.id as string,
    assignee_ids,
  );
  const groupError =
    sprintGroupIds === null
      ? null
      : await syncTicketSprintGroups(guard, ticket.id as string, sprintGroupIds);
  refresh(guard.workspace.slug);
  const success = `Created ticket #${ticket.number}: ${fields.title}`;
  const warning = joinWarnings(
    tagError
      ? tagError.includes("still appears")
        ? tagError
        : `Tags could not be saved: ${tagError}. The ticket still appears in the backlog.`
      : null,
    assigneeError,
    groupError,
    media.warning,
  );
  return { success, warning, description: media.description };
}

export async function updateTicketAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireTicketEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const ticketId = str(formData, "ticket_id");
  if (!isUuid(ticketId)) return { error: "That ticket was not found." };

  const { get, getAll } = formGetters(formData);
  const parsed = parseTicketInput(get, getAll);
  if (!parsed.ok) return { error: parsed.error };
  const { tagIds, newTags, assignee_ids, sprintGroupIds, ...fields } = parsed.value;

  const { data: owned } = await guard.supabase
    .from("tickets")
    .select("id")
    .eq("id", ticketId)
    .eq("workspace_id", guard.workspace.id)
    .maybeSingle();
  if (!owned) return { error: "That ticket was not found, or you cannot change it." };

  const media = await finalizeTicketMedia({
    ticketId,
    description: fields.description,
    formData,
  });

  const { data, error } = await guard.supabase
    .from("tickets")
    .update({ ...fields, description: media.description, assignee_id: null })
    .eq("id", ticketId)
    .eq("workspace_id", guard.workspace.id)
    .select("id, number");
  if (error) return { error: friendlyError(error.message) };
  if (!data?.length) return { error: "That ticket was not found, or you cannot change it." };

  const tagError = await syncTicketTags(guard, ticketId, tagIds, newTags);
  const assigneeError = await syncTicketAssignees(guard, ticketId, assignee_ids);
  const groupError =
    sprintGroupIds === null
      ? null
      : await syncTicketSprintGroups(guard, ticketId, sprintGroupIds);
  await flushTicketNotifications();
  refresh(guard.workspace.slug);
  const warning = joinWarnings(
    tagError
      ? tagError.includes("still appears")
        ? tagError
        : `Tags could not be updated: ${tagError}`
      : null,
    assigneeError,
    groupError,
    media.warning,
  );
  return { success: "Ticket saved.", warning, description: media.description };
}

/** Quick move from the backlog list: put a ticket in a sprint, or back in the backlog. */
export async function moveTicketSprintAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireTicketEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const ticketId = str(formData, "ticket_id");
  const sprintRaw = str(formData, "sprint_id");
  if (!isUuid(ticketId)) return { error: "That ticket was not found." };
  if (sprintRaw && !isUuid(sprintRaw)) return { error: "Choose a valid sprint." };

  const { data, error } = await guard.supabase
    .from("tickets")
    .update({ sprint_id: sprintRaw || null })
    .eq("id", ticketId)
    .eq("workspace_id", guard.workspace.id)
    .select("id");
  if (error) return { error: friendlyError(error.message) };
  if (!data?.length) return { error: "That ticket was not found, or you cannot change it." };

  await flushTicketNotifications();
  refresh(guard.workspace.slug);
  return { success: sprintRaw ? "Moved to sprint." : "Moved to backlog." };
}

async function setArchived(
  formData: FormData,
  archived: boolean,
): Promise<ActionState> {
  const guard = await requireTicketEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const ticketId = str(formData, "ticket_id");
  if (!isUuid(ticketId)) return { error: "That ticket was not found." };

  const { data, error } = await guard.supabase
    .from("tickets")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", ticketId)
    .eq("workspace_id", guard.workspace.id)
    .select("id");
  if (error) return { error: friendlyError(error.message) };
  if (!data?.length) return { error: "That ticket was not found, or you cannot change it." };

  await flushTicketNotifications();
  refresh(guard.workspace.slug);
  return { success: archived ? "Ticket archived." : "Ticket restored." };
}

/** Rename an image already stored on a ticket. The description tag keeps pointing at the same image. */
export async function renameTicketImageAction(
  workspaceSlug: string,
  ticketId: string,
  attachmentId: string,
  fileName: string,
): Promise<{ fileName: string } | { error: string }> {
  const guard = await requireTicketEditor(workspaceSlug);
  if ("error" in guard) return { error: guard.error ?? "You cannot change this ticket." };
  if (!isUuid(ticketId) || !isUuid(attachmentId)) {
    return { error: "That image was not found." };
  }

  const name = normalizeImageName(fileName);
  const { data: ticket } = await guard.supabase
    .from("tickets")
    .select("id, description")
    .eq("id", ticketId)
    .eq("workspace_id", guard.workspace.id)
    .maybeSingle();
  if (!ticket) return { error: "That ticket was not found, or you cannot change it." };

  const { data: files, error: filesError } = await guard.supabase
    .from("ticket_attachments")
    .select("id, file_name, mime_type")
    .eq("ticket_id", ticketId);
  if (filesError) return { error: friendlyError(filesError.message) };

  const rows = (files ?? []) as { id: string; file_name: string; mime_type: string }[];
  const current = rows.find((row) => row.id === attachmentId);
  if (!current || !String(current.mime_type).startsWith("image/")) {
    return { error: "That image was not found." };
  }
  const others = rows
    .filter((row) => row.id !== attachmentId && String(row.mime_type).startsWith("image/"))
    .map((row) => String(row.file_name));
  const problem = imageNameProblem(name, others);
  if (problem) return { error: problem };
  if (name === current.file_name) return { fileName: name };

  try {
    const admin = createAdminClient();
    const { error } = await admin
      .from("ticket_attachments")
      .update({ file_name: name })
      .eq("id", attachmentId)
      .eq("ticket_id", ticketId);
    if (error) return { error: friendlyError(error.message) };
  } catch {
    return { error: "That image could not be renamed." };
  }

  const description = typeof ticket.description === "string" ? ticket.description : "";
  const labeled = description ? labelImageMention(description, attachmentId, name) : description;
  if (labeled !== description) {
    await guard.supabase
      .from("tickets")
      .update({ description: labeled })
      .eq("id", ticketId)
      .eq("workspace_id", guard.workspace.id);
  }

  return { fileName: name };
}

export async function archiveTicketAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return setArchived(formData, true);
}

export async function restoreTicketAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  return setArchived(formData, false);
}

/**
 * Quick sprint creation from the backlog page. The Board has the full sprint form; epics are
 * created on the Epics page.
 */
export async function createSprintAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireTicketEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const name = parseShortName(str(formData, "name"), "sprint");
  if (!name.ok) return { error: name.error };
  const status = str(formData, "status") === "active" ? "active" : "planned";

  const { error } = await guard.supabase
    .from("sprints")
    .insert({ workspace_id: guard.workspace.id, name: name.name, status });
  if (error) return { error: friendlyError(error.message) };

  refresh(guard.workspace.slug);
  return { success: `Created ${status} sprint "${name.name}".` };
}
