import { createAdminClient } from "@/lib/supabase/admin";
import { htmlToPlainText, plainTextToHtml, sanitizeIntakeHtml } from "@/lib/intake/sanitize";
import { scoreSimilarTickets, type SimilarCandidate } from "@/lib/intake/similar";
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

export async function searchSimilarTickets(input: {
  workspaceId: string;
  title: string;
  description: string;
}): Promise<
  | {
      ok: true;
      tickets: {
        id: string;
        number: number;
        title: string;
        ticketType: string;
        description: string;
        requestCount: number;
      }[];
    }
  | { ok: false; error: string; status: number }
> {
  if (!isUuid(input.workspaceId)) return { ok: false, error: "Choose a workspace.", status: 400 };
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("tickets")
    .select("id, number, title, description, ticket_type, request_count, assignee_id")
    .eq("workspace_id", input.workspaceId)
    .is("archived_at", null)
    .is("sprint_id", null)
    .order("number", { ascending: false })
    .limit(300);
  if (error) {
    return {
      ok: false,
      error: missingSchema(error.message) ? MIGRATION_HINT : "Similar tickets could not be searched.",
      status: 500,
    };
  }

  const rows = (data ?? []).filter((row) => !row.assignee_id);
  const unassigned = await unassignedTicketIds(
    admin,
    rows.map((row) => row.id as string),
  );
  const candidates: SimilarCandidate[] = rows
    .filter((row) => unassigned.has(row.id as string))
    .map((row) => ({
      id: row.id as string,
      number: row.number as number,
      title: row.title as string,
      description: (row.description as string | null) ?? null,
      ticket_type: row.ticket_type as string,
      request_count: Number(row.request_count ?? 0),
    }));

  const matches = scoreSimilarTickets(
    { title: input.title, description: htmlToPlainText(input.description) || input.description },
    candidates,
  );

  return {
    ok: true,
    tickets: matches.map((match) => ({
      id: match.id,
      number: match.number,
      title: match.title,
      ticketType: match.ticket_type,
      description: sanitizeIntakeHtml(match.description ?? ""),
      requestCount: match.request_count,
    })),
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
  const nextDescription = `${prefix}${addition}`.slice(0, 40000);
  await admin.from("tickets").update({ description: nextDescription }).eq("id", input.ticketId);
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
