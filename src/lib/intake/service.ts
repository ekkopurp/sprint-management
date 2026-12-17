import { createAdminClient } from "@/lib/supabase/admin";
import { htmlToPlainText, plainTextToHtml, sanitizeIntakeHtml } from "@/lib/intake/sanitize";
import {
  buildSimilarSearchResult,
  classifyIntakeTicketPlace,
  type IntakeTicketPlace,
  type LocatedCandidate,
} from "@/lib/intake/similar";
import {
  computeRequestCount,
  parseAddendumBody,
  parseIntakeTicket,
  parseSubmitter,
  validateAttachment,
  MAX_ATTACHMENTS,
  type IntakeFieldErrors,
} from "@/lib/intake/validate";
import { isUuid } from "@/lib/tickets/options";
import { DESCRIPTION_STORED_MAX } from "@/lib/tickets/validate";

const MIGRATION_HINT =
  "Ticket intake is not ready yet. Apply supabase/migrations/20261214160000_product_ticket_intake.sql, then try again.";

function missingSchema(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("schema cache") ||
    lower.includes("does not exist") ||
    lower.includes("could not find") ||
    lower.includes("column")
  );
}

function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80) || "attachment";
}

export async function listIntakeWorkspaces(): Promise<
  { ok: true; workspaces: { id: string; name: string }[] } | { ok: false; error: string; status: number }
> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("workspaces")
    .select("id, name")
    .is("archived_at", null)
    .order("name");
  if (error) return { ok: false, error: "Workspaces could not be loaded.", status: 500 };
  return {
    ok: true,
    workspaces: (data ?? []).map((row) => ({ id: row.id as string, name: row.name as string })),
  };
}

export async function listIntakeEpics(
  workspaceId: string,
): Promise<
  { ok: true; epics: { id: string; title: string }[] } | { ok: false; error: string; status: number }
> {
  if (!isUuid(workspaceId)) return { ok: false, error: "Choose a workspace.", status: 400 };
  const admin = createAdminClient();
  const { data: workspace } = await admin
    .from("workspaces")
    .select("id")
    .eq("id", workspaceId)
    .is("archived_at", null)
    .maybeSingle();
  if (!workspace) return { ok: false, error: "That workspace was not found.", status: 404 };

  const { data, error } = await admin
    .from("epics")
    .select("id, title")
    .eq("workspace_id", workspaceId)
    .is("archived_at", null)
    .order("title");
  if (error) return { ok: false, error: "Epics could not be loaded.", status: 500 };
  return {
    ok: true,
    epics: (data ?? []).map((row) => ({ id: row.id as string, title: row.title as string })),
  };
}

type BacklogListRow = {
  id: string;
  number: number;
  title: string;
  description: string | null;
  ticket_type: string;
  request_count: number | null;
  assignee_id: string | null;
  sprint_id: string | null;
};

function toBacklogTicket(
  row: BacklogListRow,
  place: "unassigned_backlog" | "sprint_backlog",
  sprintName: string | null,
): SimilarTicketResult {
  return {
    id: row.id,
    number: row.number,
    title: row.title,
    ticketType: row.ticket_type,
    description: sanitizeIntakeHtml(row.description ?? ""),
    requestCount: Number(row.request_count ?? 0),
    place,
    sprintName,
  };
}

export type ConfirmationSprintColumn = {
  id: string;
  name: string;
  tickets: SimilarTicketResult[];
};

export async function listConfirmationBacklog(
  workspaceId: string,
): Promise<
  | { ok: true; unassigned: SimilarTicketResult[]; sprints: ConfirmationSprintColumn[] }
  | { ok: false; error: string; status: number }
> {
  if (!isUuid(workspaceId)) return { ok: false, error: "Choose a workspace.", status: 400 };
  const admin = createAdminClient();
  const { data: workspace } = await admin
    .from("workspaces")
    .select("id")
    .eq("id", workspaceId)
    .is("archived_at", null)
    .maybeSingle();
  if (!workspace) return { ok: false, error: "That workspace was not found.", status: 404 };

  const { data: sprintData, error: sprintError } = await admin
    .from("sprints")
    .select("id, name, status, created_at")
    .eq("workspace_id", workspaceId)
    .eq("status", "planned")
    .order("created_at", { ascending: false });
  if (sprintError) {
    return {
      ok: false,
      error: missingSchema(sprintError.message) ? MIGRATION_HINT : "The backlog could not be loaded.",
      status: 500,
    };
  }
  const plannedSprints = (sprintData ?? []) as Array<{
    id: string;
    name: string;
    status: string;
    created_at: string;
  }>;
  const sprintNameById = new Map(plannedSprints.map((sprint) => [sprint.id, sprint.name]));
  const plannedIds = plannedSprints.map((sprint) => sprint.id);

  const unassignedQuery = admin
    .from("tickets")
    .select("id, number, title, description, ticket_type, request_count, assignee_id, sprint_id")
    .eq("workspace_id", workspaceId)
    .is("archived_at", null)
    .is("sprint_id", null)
    .order("number", { ascending: false })
    .limit(200);
  const sprintQuery = plannedIds.length
    ? admin
        .from("tickets")
        .select("id, number, title, description, ticket_type, request_count, assignee_id, sprint_id")
        .eq("workspace_id", workspaceId)
        .is("archived_at", null)
        .in("sprint_id", plannedIds)
        .order("number", { ascending: false })
        .limit(200)
    : Promise.resolve({ data: [] as BacklogListRow[], error: null });

  const [unassignedResult, sprintResult] = await Promise.all([unassignedQuery, sprintQuery]);
  const queryError = unassignedResult.error ?? sprintResult.error;
  if (queryError) {
    return {
      ok: false,
      error: missingSchema(queryError.message) ? MIGRATION_HINT : "The backlog could not be loaded.",
      status: 500,
    };
  }

  const openRows = (unassignedResult.data ?? []) as BacklogListRow[];
  const unassignedIds = await unassignedTicketIds(
    admin,
    openRows.map((row) => row.id),
  );
  const unassigned = openRows
    .filter((row) => !row.assignee_id && unassignedIds.has(row.id))
    .map((row) => toBacklogTicket(row, "unassigned_backlog", null));
  const ticketsBySprint = new Map<string, SimilarTicketResult[]>();
  for (const row of (sprintResult.data ?? []) as BacklogListRow[]) {
    if (!row.sprint_id) continue;
    const tickets = ticketsBySprint.get(row.sprint_id) ?? [];
    tickets.push(
      toBacklogTicket(row, "sprint_backlog", sprintNameById.get(row.sprint_id) ?? null),
    );
    ticketsBySprint.set(row.sprint_id, tickets);
  }
  const sprints = plannedSprints.map((sprint) => ({
    id: sprint.id,
    name: sprint.name,
    tickets: ticketsBySprint.get(sprint.id) ?? [],
  }));
  return { ok: true, unassigned, sprints };
}

async function unassignedTicketIds(
  admin: ReturnType<typeof createAdminClient>,
  ticketIds: string[],
): Promise<Set<string>> {
  if (!ticketIds.length) return new Set();
  const { data, error } = await admin
    .from("ticket_assignees")
    .select("ticket_id")
    .in("ticket_id", ticketIds);
  if (error) return new Set(ticketIds);
  const assigned = new Set((data ?? []).map((row) => row.ticket_id as string));
  return new Set(ticketIds.filter((id) => !assigned.has(id)));
}

const SIMILAR_TICKET_COLUMNS =
  "id, number, title, description, ticket_type, request_count, assignee_id, sprint_id, epic_id";

type SimilarTicketRow = {
  id: string;
  number: number;
  title: string;
  description: string | null;
  ticket_type: string;
  request_count: number | null;
  assignee_id: string | null;
  sprint_id: string | null;
  epic_id: string | null;
};

type SprintSearchRow = {
  id: string;
  name: string;
  status: string;
};

export type SimilarTicketResult = {
  id: string;
  number: number;
  title: string;
  ticketType: string;
  description: string;
  requestCount: number;
  place: IntakeTicketPlace;
  sprintName: string | null;
};

function sprintStatus(value: string | null | undefined): "planned" | "active" | "completed" | null {
  if (value === "planned" || value === "active" || value === "completed") return value;
  return null;
}

function presentSimilarTicket(ticket: LocatedCandidate): SimilarTicketResult {
  return {
    id: ticket.id,
    number: ticket.number,
    title: ticket.title,
    ticketType: ticket.ticket_type,
    description: sanitizeIntakeHtml(ticket.description ?? ""),
    requestCount: ticket.request_count,
    place: ticket.place,
    sprintName: ticket.sprint_name,
  };
}

export async function searchSimilarTickets(input: {
  workspaceId: string;
  title: string;
  description: string;
  epicId?: string;
}): Promise<
  | { ok: true; tickets: SimilarTicketResult[]; epicTickets: SimilarTicketResult[] }
  | { ok: false; error: string; status: number }
> {
  if (!isUuid(input.workspaceId)) return { ok: false, error: "Choose a workspace.", status: 400 };
  const admin = createAdminClient();
  const epicId = input.epicId && isUuid(input.epicId) ? input.epicId : null;

  const { data: sprintData, error: sprintError } = await admin
    .from("sprints")
    .select("id, name, status")
    .eq("workspace_id", input.workspaceId);
  if (sprintError) {
    return {
      ok: false,
      error: missingSchema(sprintError.message) ? MIGRATION_HINT : "Similar tickets could not be searched.",
      status: 500,
    };
  }

  const sprints = new Map<string, SprintSearchRow>();
  for (const sprint of (sprintData ?? []) as SprintSearchRow[]) {
    sprints.set(sprint.id, sprint);
  }
  const openSprintIds = [...sprints.values()]
    .filter((sprint) => sprint.status === "planned" || sprint.status === "active")
    .map((sprint) => sprint.id);

  const backlogQuery = admin
    .from("tickets")
    .select(SIMILAR_TICKET_COLUMNS)
    .eq("workspace_id", input.workspaceId)
    .is("archived_at", null)
    .is("sprint_id", null)
    .order("number", { ascending: false })
    .limit(300);
  const sprintTicketQuery = openSprintIds.length
    ? admin
        .from("tickets")
        .select(SIMILAR_TICKET_COLUMNS)
        .eq("workspace_id", input.workspaceId)
        .is("archived_at", null)
        .in("sprint_id", openSprintIds)
        .order("number", { ascending: false })
        .limit(300)
    : Promise.resolve({ data: [] as SimilarTicketRow[], error: null });
  const epicQuery = epicId
    ? admin
        .from("tickets")
        .select(SIMILAR_TICKET_COLUMNS)
        .eq("workspace_id", input.workspaceId)
        .eq("epic_id", epicId)
        .is("archived_at", null)
        .order("number", { ascending: false })
        .limit(80)
    : Promise.resolve({ data: [] as SimilarTicketRow[], error: null });

  const [backlogResult, sprintTicketResult, epicResult] = await Promise.all([
    backlogQuery,
    sprintTicketQuery,
    epicQuery,
  ]);
  const queryError = backlogResult.error ?? sprintTicketResult.error ?? epicResult.error;
  if (queryError) {
    return {
      ok: false,
      error: missingSchema(queryError.message) ? MIGRATION_HINT : "Similar tickets could not be searched.",
      status: 500,
    };
  }

  const rowsById = new Map<string, SimilarTicketRow>();
  for (const row of [
    ...((backlogResult.data ?? []) as SimilarTicketRow[]),
    ...((sprintTicketResult.data ?? []) as SimilarTicketRow[]),
    ...((epicResult.data ?? []) as SimilarTicketRow[]),
  ]) {
    rowsById.set(row.id, row);
  }
  const rows = [...rowsById.values()];
  const unassigned = await unassignedTicketIds(
    admin,
    rows.filter((row) => !row.sprint_id).map((row) => row.id),
  );

  const candidates: LocatedCandidate[] = [];
  for (const row of rows) {
    const sprint = row.sprint_id ? sprints.get(row.sprint_id) : undefined;
    const place = classifyIntakeTicketPlace({
      sprintId: row.sprint_id,
      sprintStatus: sprint ? sprintStatus(sprint.status) : null,
      hasAssignee: Boolean(row.assignee_id) || (!row.sprint_id && !unassigned.has(row.id)),
    });
    if (!place) continue;
    candidates.push({
      id: row.id,
      number: row.number,
      title: row.title,
      description: row.description,
      ticket_type: row.ticket_type,
      request_count: Number(row.request_count ?? 0),
      place,
      sprint_name: place === "unassigned_backlog" ? null : (sprint?.name ?? null),
      epic_id: row.epic_id,
    });
  }

  const description = htmlToPlainText(input.description) || input.description;
  const result = buildSimilarSearchResult({ title: input.title, description }, candidates, epicId);
  return {
    ok: true,
    tickets: result.matches.map(presentSimilarTicket),
    epicTickets: result.epicTickets.map(presentSimilarTicket),
  };
}

async function refreshRequestCount(
  admin: ReturnType<typeof createAdminClient>,
  ticketId: string,
): Promise<number> {
  const [{ count: upvotes }, { count: addendums }, { data: ticket }] = await Promise.all([
    admin.from("ticket_upvotes").select("email", { count: "exact", head: true }).eq("ticket_id", ticketId),
    admin.from("ticket_addendums").select("id", { count: "exact", head: true }).eq("ticket_id", ticketId),
    admin.from("tickets").select("source").eq("id", ticketId).maybeSingle(),
  ]);
  const requestCount = computeRequestCount(
    upvotes ?? 0,
    addendums ?? 0,
    ticket?.source === "intake",
  );
  await admin.from("tickets").update({ request_count: requestCount }).eq("id", ticketId);
  return requestCount;
}

async function subscribe(
  admin: ReturnType<typeof createAdminClient>,
  ticketId: string,
  email: string,
): Promise<void> {
  await admin.from("ticket_subscribers").upsert(
    { ticket_id: ticketId, email },
    { onConflict: "ticket_id,email" },
  );
}

async function loadOpenUnassignedTicket(
  admin: ReturnType<typeof createAdminClient>,
  ticketId: string,
  workspaceId: string,
) {
  if (!isUuid(ticketId) || !isUuid(workspaceId)) return null;
  const { data } = await admin
    .from("tickets")
    .select("id, workspace_id, description, sprint_id, archived_at, assignee_id, request_count")
    .eq("id", ticketId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (!data || data.archived_at || data.sprint_id || data.assignee_id) return null;
  const unassigned = await unassignedTicketIds(admin, [ticketId]);
  if (!unassigned.has(ticketId)) return null;
  return data;
}

export async function createIntakeTicket(
  form: FormData,
): Promise<
  | { ok: true; number: number; title: string }
  | { ok: false; error: string; errors?: IntakeFieldErrors; status: number }
> {
  const parsed = parseIntakeTicket({
    submitterName: String(form.get("submitterName") ?? ""),
    submitterEmail: String(form.get("submitterEmail") ?? ""),
    workspaceId: String(form.get("workspaceId") ?? ""),
    title: String(form.get("title") ?? ""),
    ticketType: String(form.get("ticketType") ?? ""),
    epicId: String(form.get("epicId") ?? ""),
    description: String(form.get("description") ?? ""),
  });
  if (!parsed.ok) {
    return { ok: false, error: "Check the highlighted fields.", errors: parsed.errors, status: 400 };
  }

  const files = form
    .getAll("attachments")
    .filter((item): item is File => item instanceof File && item.size > 0);
  if (files.length > MAX_ATTACHMENTS) {
    return {
      ok: false,
      error: `Attach at most ${MAX_ATTACHMENTS} files.`,
      errors: { attachments: `Attach at most ${MAX_ATTACHMENTS} files.` },
      status: 400,
    };
  }
  for (const file of files) {
    const problem = validateAttachment(file);
    if (problem) {
      return { ok: false, error: problem, errors: { attachments: problem }, status: 400 };
    }
  }

  const admin = createAdminClient();
  const value = parsed.value;
  const { data: workspace } = await admin
    .from("workspaces")
    .select("id")
    .eq("id", value.workspaceId)
    .is("archived_at", null)
    .maybeSingle();
  if (!workspace) return { ok: false, error: "Choose a workspace.", status: 400 };

  if (value.epicId) {
    const { data: epic } = await admin
      .from("epics")
      .select("id")
      .eq("id", value.epicId)
      .eq("workspace_id", value.workspaceId)
      .is("archived_at", null)
      .maybeSingle();
    if (!epic) {
      return {
        ok: false,
        error: "Choose an epic from this workspace.",
        errors: { epicId: "Choose an epic from this workspace." },
        status: 400,
      };
    }
  }

  const { data: stage } = await admin
    .from("kanban_stages")
    .select("id")
    .eq("workspace_id", value.workspaceId)
    .order("position")
    .limit(1)
    .maybeSingle();
  if (!stage) return { ok: false, error: "This workspace has no board stages yet.", status: 400 };

  const { data: ticket, error } = await admin
    .from("tickets")
    .insert({
      workspace_id: value.workspaceId,
      title: value.title,
      description: value.descriptionHtml,
      ticket_type: value.ticketType,
      priority: "medium",
      stage_id: stage.id,
      sprint_id: null,
      epic_id: value.epicId,
      assignee_id: null,
      reporter_id: null,
      source: "intake",
      submitter_name: value.submitterName,
      submitter_email: value.submitterEmail,
      reviewed_at: null,
      request_count: 1,
    })
    .select("id, number, title")
    .single();

  if (error || !ticket) {
    return {
      ok: false,
      error: error && missingSchema(error.message) ? MIGRATION_HINT : "The ticket could not be created.",
      status: 500,
    };
  }

  await subscribe(admin, ticket.id as string, value.submitterEmail);

  for (const file of files) {
    const path = `${ticket.id}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
    const { error: uploadError } = await admin.storage
      .from("ticket-attachments")
      .upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) continue;
    await admin.from("ticket_attachments").insert({
      ticket_id: ticket.id,
      storage_path: path,
      file_name: file.name.slice(0, 200),
      mime_type: file.type,
      byte_size: file.size,
    });
  }

  return { ok: true, number: ticket.number as number, title: ticket.title as string };
}

export async function addTicketAddendum(input: {
  ticketId: string;
  workspaceId: string;
  submitterName: string;
  submitterEmail: string;
  body: string;
}): Promise<{ ok: true; requestCount: number } | { ok: false; error: string; status: number }> {
  const submitter = parseSubmitter(input.submitterName, input.submitterEmail);
  if (!submitter.ok) {
    return { ok: false, error: Object.values(submitter.errors)[0] ?? "Check your name and email.", status: 400 };
  }
  const body = parseAddendumBody(input.body);
  if (!body.ok) return { ok: false, error: body.error, status: 400 };

  const admin = createAdminClient();
  const ticket = await loadOpenUnassignedTicket(admin, input.ticketId, input.workspaceId);
  if (!ticket) return { ok: false, error: "That ticket is no longer available to update.", status: 404 };

  const { error } = await admin.from("ticket_addendums").insert({
    ticket_id: input.ticketId,
    submitter_name: submitter.name,
    submitter_email: submitter.email,
    body: body.body,
  });
  if (error) {
    return {
      ok: false,
      error: missingSchema(error.message) ? MIGRATION_HINT : "The addendum could not be saved.",
      status: 500,
    };
  }

  const existing = (ticket.description as string | null) ?? "";
  const prefix = existing && !/<[a-z]/i.test(existing) ? plainTextToHtml(existing) : existing;
  const addition = `<h3>Addendum from ${plainTextToHtml(submitter.name).replace(/<\/?p>/g, "")}</h3>${plainTextToHtml(body.body)}`;
  const nextDescription = `${prefix}${addition}`;
  if (nextDescription.length <= DESCRIPTION_STORED_MAX) {
    await admin.from("tickets").update({ description: nextDescription }).eq("id", input.ticketId);
  }
  await subscribe(admin, input.ticketId, submitter.email);
  const requestCount = await refreshRequestCount(admin, input.ticketId);
  return { ok: true, requestCount };
}

export async function upvoteTicket(input: {
  ticketId: string;
  workspaceId: string;
  submitterName: string;
  submitterEmail: string;
}): Promise<
  | { ok: true; requestCount: number; alreadyUpvoted: boolean }
  | { ok: false; error: string; status: number }
> {
  const submitter = parseSubmitter(input.submitterName, input.submitterEmail);
  if (!submitter.ok) {
    return { ok: false, error: Object.values(submitter.errors)[0] ?? "Check your name and email.", status: 400 };
  }

  const admin = createAdminClient();
  const ticket = await loadOpenUnassignedTicket(admin, input.ticketId, input.workspaceId);
  if (!ticket) return { ok: false, error: "That ticket is no longer available to update.", status: 404 };

  const { error } = await admin.from("ticket_upvotes").insert({
    ticket_id: input.ticketId,
    email: submitter.email,
  });
  const alreadyUpvoted = Boolean(error && (error.code === "23505" || error.message.toLowerCase().includes("duplicate")));
  if (error && !alreadyUpvoted) {
    return {
      ok: false,
      error: missingSchema(error.message) ? MIGRATION_HINT : "The upvote could not be saved.",
      status: 500,
    };
  }

  await subscribe(admin, input.ticketId, submitter.email);
  const requestCount = alreadyUpvoted
    ? Number(ticket.request_count ?? 0)
    : await refreshRequestCount(admin, input.ticketId);
  return { ok: true, requestCount, alreadyUpvoted };
}
