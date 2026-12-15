"use server";

import { revalidatePath } from "next/cache";
import { friendlyError } from "@/lib/actions/errors";
import { requireTicketEditor, str } from "@/lib/actions/guards";
import { parseCompleteChoice, parseSprintInput } from "@/lib/sprints/rules";
import { isUuid } from "@/lib/tickets/options";
import type { ActionState } from "@/types/app";
import { flushTicketNotifications } from "@/lib/intake/notifications";

function refresh(slug: string) {
  revalidatePath(`/w/${slug}`, "layout");
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function createSprintWithDetailsAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireTicketEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const parsed = parseSprintInput((key) => str(formData, key));
  if (!parsed.ok) return { error: parsed.error };

  const startNow = str(formData, "start_now") === "on";
  const status = startNow ? "active" : "planned";
  const { error } = await guard.supabase.from("sprints").insert({
    workspace_id: guard.workspace.id,
    ...parsed.value,
    starts_on: parsed.value.starts_on ?? (startNow ? todayUtc() : null),
    status,
  });
  if (error) return { error: friendlyError(error.message) };

  await flushTicketNotifications();
  refresh(guard.workspace.slug);
  return {
    success: startNow
      ? `Created and started "${parsed.value.name}".`
      : `Created sprint "${parsed.value.name}". Start it when the team is ready.`,
  };
}

export async function updateSprintAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireTicketEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const sprintId = str(formData, "sprint_id");
  if (!isUuid(sprintId)) return { error: "That sprint was not found." };
  const parsed = parseSprintInput((key) => str(formData, key));
  if (!parsed.ok) return { error: parsed.error };

  const { data, error } = await guard.supabase
    .from("sprints")
    .update(parsed.value)
    .eq("id", sprintId)
    .eq("workspace_id", guard.workspace.id)
    .select("id");
  if (error) return { error: friendlyError(error.message) };
  if (!data?.length) return { error: "That sprint was not found, or you cannot change it." };

  refresh(guard.workspace.slug);
  return { success: "Sprint saved." };
}

export async function startSprintAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireTicketEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const sprintId = str(formData, "sprint_id");
  if (!isUuid(sprintId)) return { error: "That sprint was not found." };

  const { data: sprint } = await guard.supabase
    .from("sprints")
    .select("status, starts_on")
    .eq("id", sprintId)
    .eq("workspace_id", guard.workspace.id)
    .maybeSingle();
  if (!sprint) return { error: "That sprint was not found." };
  if (sprint.status !== "planned") return { error: "Only a planned sprint can be started." };

  const { data, error } = await guard.supabase
    .from("sprints")
    .update({ status: "active", starts_on: sprint.starts_on ?? todayUtc() })
    .eq("id", sprintId)
    .eq("workspace_id", guard.workspace.id)
    .eq("status", "planned")
    .select("id");
  if (error) return { error: friendlyError(error.message) };
  if (!data?.length) return { error: "That sprint was not found, or you cannot change it." };

  await flushTicketNotifications();
  refresh(guard.workspace.slug);
  return { success: "Sprint started. Tickets can now move across the board." };
}

/**
 * Completes a sprint. If tickets are unfinished the person must have chosen what happens to
 * them (backlog / another sprint / leave): the database refuses to guess.
 */
export async function completeSprintAction(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const guard = await requireTicketEditor(str(formData, "workspace_slug"));
  if ("error" in guard) return { error: guard.error };

  const sprintId = str(formData, "sprint_id");
  if (!isUuid(sprintId)) return { error: "That sprint was not found." };

  const unfinishedCount = Number(str(formData, "unfinished_count")) || 0;
  const choice = parseCompleteChoice((key) => str(formData, key), unfinishedCount);
  if (!choice.ok) return { error: choice.error };

  const { data, error } = await guard.supabase.rpc("complete_sprint", {
    p_sprint_id: sprintId,
    p_unfinished: choice.value.unfinished,
    p_target_sprint_id: choice.value.targetSprintId,
  });
  if (error) return { error: friendlyError(error.message) };

  await flushTicketNotifications();
  refresh(guard.workspace.slug);
  const moved = Number(data) || 0;
  return {
    success: moved
      ? `Sprint completed. ${moved} unfinished ticket${moved === 1 ? "" : "s"} moved as you chose.`
      : "Sprint completed.",
  };
}

/** Drag-and-drop / stage dropdown: put a ticket in a stage, in front of another card. */
export async function moveBoardTicketAction(input: {
  workspaceSlug: string;
  ticketId: string;
  stageId: string;
  beforeTicketId?: string | null;
}): Promise<{ error?: string }> {
  const guard = await requireTicketEditor(String(input.workspaceSlug ?? ""));
  if ("error" in guard) return { error: guard.error };

  if (!isUuid(input.ticketId) || !isUuid(input.stageId)) {
    return { error: "That move was not understood. Reload the page and try again." };
  }
  const before = input.beforeTicketId ?? null;
  if (before !== null && !isUuid(before)) {
    return { error: "That move was not understood. Reload the page and try again." };
  }

  const { error } = await guard.supabase.rpc("move_ticket", {
    p_ticket_id: input.ticketId,
    p_stage_id: input.stageId,
    p_before_ticket_id: before,
  });
  if (error) {
    refresh(guard.workspace.slug);
    return { error: friendlyError(error.message) };
  }

  await flushTicketNotifications();
  refresh(guard.workspace.slug);
  return {};
}

/**
 * Backlog split-screen drag-and-drop: put a ticket in the general backlog or a planned
 * sprint list, optionally in front of another card. Does not change stage.
 */
export async function moveBacklogTicketAction(input: {
  workspaceSlug: string;
  ticketId: string;
  sprintId: string | null;
  beforeTicketId?: string | null;
}): Promise<{ error?: string }> {
  const guard = await requireTicketEditor(String(input.workspaceSlug ?? ""));
  if ("error" in guard) return { error: guard.error };

  if (!isUuid(input.ticketId)) {
    return { error: "That move was not understood. Reload the page and try again." };
  }
  const sprintId = input.sprintId ?? null;
  if (sprintId !== null && !isUuid(sprintId)) {
    return { error: "That move was not understood. Reload the page and try again." };
  }
  const before = input.beforeTicketId ?? null;
  if (before !== null && !isUuid(before)) {
    return { error: "That move was not understood. Reload the page and try again." };
  }

  const { error } = await guard.supabase.rpc("move_backlog_ticket", {
    p_ticket_id: input.ticketId,
    p_sprint_id: sprintId,
    p_before_ticket_id: before,
  });
  if (error) {
    refresh(guard.workspace.slug);
    return { error: friendlyError(error.message) };
  }

  await flushTicketNotifications();
  refresh(guard.workspace.slug);
  return {};
}
