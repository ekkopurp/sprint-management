"use server";

import { revalidatePath } from "next/cache";
import { requireTicketEditor, str } from "@/lib/actions/guards";
import { isUuid } from "@/lib/tickets/options";
import { parseShortName, parseTicketInput } from "@/lib/tickets/validate";
import type { ActionState } from "@/types/app";

type Editor = Extract<
  Awaited<ReturnType<typeof requireTicketEditor>>,
  { supabase: unknown }
>;

function refresh(slug: string) {
  revalidatePath(`/w/${slug}`, "layout");
}

/** Database guard rails raise readable messages; row-level-security failures do not. */
function friendlyError(message: string): string {
  if (message.includes("row-level security")) {
    return "You do not have permission to do that.";
  }
  return message;
}

/**
 * Makes the ticket's tags exactly `names`: creates missing tags (case-insensitive match
 * on the workspace's existing tags), links new ones first, then unlinks removed ones.
 */
async function syncTicketTags(
  guard: Editor,
  ticketId: string,
  names: string[],
): Promise<string | null> {
  const { supabase, workspace } = guard;

  const { data: existing, error: tagsError } = await supabase
    .from("tags")
    .select("id, name")
    .eq("workspace_id", workspace.id);
  if (tagsError) return friendlyError(tagsError.message);

  const byName = new Map(
    (existing ?? []).map((t) => [String(t.name).toLowerCase(), t.id as string]),
  );

  const wantedIds: string[] = [];
  for (const name of names) {
    let id = byName.get(name.toLowerCase());
    if (!id) {
      const { data: created, error } = await supabase
        .from("tags")
        .insert({ workspace_id: workspace.id, name })
        .select("id")
        .single();
      if (error) {
        // Someone created the same tag a moment ago: read it back.
        const { data: again } = await supabase
          .from("tags")
          .select("id")
          .eq("workspace_id", workspace.id)
          .ilike("name", name.replace(/[\\%_]/g, "\\$&"))
          .maybeSingle();
        if (!again) return friendlyError(error.message);
        id = again.id as string;
      } else {
        id = created.id as string;
      }
      byName.set(name.toLowerCase(), id);
    }
    wantedIds.push(id);
  }

  const { data: current, error: currentError } = await supabase
    .from("ticket_tags")
    .select("tag_id")
    .eq("ticket_id", ticketId);
  if (currentError) return friendlyError(currentError.message);

  const currentIds = new Set((current ?? []).map((row) => row.tag_id as string));
  const toAdd = wantedIds.filter((id) => !currentIds.has(id));
  const toRemove = [...currentIds].filter((id) => !wantedIds.includes(id));

  if (toAdd.length) {
    const { error } = await supabase
      .from("ticket_tags")
      .insert(toAdd.map((tag_id) => ({ ticket_id: ticketId, tag_id })));
    if (error) return friendlyError(error.message);
  }
  if (toRemove.length) {
    const { error } = await supabase
      .from("ticket_tags")
      .delete()
      .eq("ticket_id", ticketId)
      .in("tag_id", toRemove);
    if (error) return friendlyError(error.message);
  }
  return null;
}

export async function createTicketAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireTicketEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const parsed = parseTicketInput((key) => str(formData, key));
  if (!parsed.ok) return { error: parsed.error };
  const { tagNames, ...fields } = parsed.value;

  // New tickets start in the first board stage (To Do by default).
  const { data: stage } = await guard.supabase
    .from("kanban_stages")
    .select("id")
    .eq("workspace_id", guard.workspace.id)
    .order("position")
    .limit(1)
    .maybeSingle();
  if (!stage) return { error: "This workspace has no board stages yet." };

  const { data: ticket, error } = await guard.supabase
    .from("tickets")
    .insert({
      ...fields,
      workspace_id: guard.workspace.id,
      stage_id: stage.id,
      reporter_id: guard.user.id,
    })
    .select("id, number")
    .single();
  if (error) return { error: friendlyError(error.message) };

  const tagError = await syncTicketTags(guard, ticket.id as string, tagNames);
  refresh(guard.workspace.slug);
  if (tagError) {
    return {
      error: `Ticket #${ticket.number} was created, but its tags could not be saved: ${tagError}`,
    };
  }
  return { success: `Created ticket #${ticket.number}: ${fields.title}` };
}

export async function updateTicketAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireTicketEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const ticketId = str(formData, "ticket_id");
  if (!isUuid(ticketId)) return { error: "That ticket was not found." };

  const parsed = parseTicketInput((key) => str(formData, key));
  if (!parsed.ok) return { error: parsed.error };
  const { tagNames, ...fields } = parsed.value;

  const { data, error } = await guard.supabase
    .from("tickets")
    .update(fields)
    .eq("id", ticketId)
    .eq("workspace_id", guard.workspace.id)
    .select("id, number");
  if (error) return { error: friendlyError(error.message) };
  if (!data?.length) return { error: "That ticket was not found, or you cannot change it." };

  const tagError = await syncTicketTags(guard, ticketId, tagNames);
  refresh(guard.workspace.slug);
  if (tagError) return { error: `Saved, but the tags could not be updated: ${tagError}` };
  return { success: "Ticket saved." };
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

  refresh(guard.workspace.slug);
  return { success: archived ? "Ticket archived." : "Ticket restored." };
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
 * Minimal sprint / epic creation so the backlog can be exercised end to end.
 * The full sprint board (Phase 4) and epic screens (Phase 5) replace these.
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

export async function createEpicAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireTicketEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const title = parseShortName(str(formData, "title"), "epic");
  if (!title.ok) return { error: title.error };

  const { error } = await guard.supabase
    .from("epics")
    .insert({ workspace_id: guard.workspace.id, title: title.name });
  if (error) return { error: friendlyError(error.message) };

  refresh(guard.workspace.slug);
  return { success: `Created epic "${title.name}".` };
}
