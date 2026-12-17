"use client";

import { useEffect, useMemo, useState } from "react";
import { RichTextEditor } from "@/components/intake/rich-text-editor";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui/styles";
import { htmlToPlainText, sanitizeIntakeHtml } from "@/lib/intake/sanitize";
import { liveDraftRecommendations } from "@/lib/intake/refine";
import {
  isValidEmail,
  MAX_ATTACHMENTS,
  missingAttachmentWarning,
  validateAttachment,
  type IntakeFieldErrors,
} from "@/lib/intake/validate";
import type { IntakeTicketPlace } from "@/lib/intake/similar";
import { TICKET_TYPES, TICKET_TYPE_LABELS } from "@/lib/tickets/options";
import { TITLE_MAX } from "@/lib/tickets/validate";

type WorkspaceOption = { id: string; name: string };
type EpicOption = { id: string; title: string };
type SimilarTicket = {
  id: string;
  number: number;
  title: string;
  ticketType: string;
  description: string;
  requestCount: number;
  place: IntakeTicketPlace;
  sprintName: string | null;
};

type SprintColumn = { id: string; name: string; tickets: SimilarTicket[] };

type ConfirmationBacklog = { unassigned: SimilarTicket[]; sprints: SprintColumn[] };

const emptyBacklog: ConfirmationBacklog = { unassigned: [], sprints: [] };

function withRequestCount(
  board: ConfirmationBacklog,
  ticketId: string,
  requestCount: number,
): ConfirmationBacklog {
  const mapTickets = (tickets: SimilarTicket[]) =>
    tickets.map((ticket) => (ticket.id === ticketId ? { ...ticket, requestCount } : ticket));
  return {
    unassigned: mapTickets(board.unassigned),
    sprints: board.sprints.map((sprint) => ({ ...sprint, tickets: mapTickets(sprint.tickets) })),
  };
}

const labelClass = "text-sm font-medium text-[var(--ink)]";

function fieldError(errors: IntakeFieldErrors, key: keyof IntakeFieldErrors) {
  return errors[key] ? (
    <p className="text-sm text-red-700" role="alert">
      {errors[key]}
    </p>
  ) : null;
}

function placeLabel(ticket: SimilarTicket): string {
  if (ticket.place === "sprint_backlog") {
    return ticket.sprintName ? `Sprint backlog · ${ticket.sprintName}` : "Sprint backlog";
  }
  if (ticket.place === "backlog") return "Backlog";
  return "Unassigned backlog";
}

function TicketPlaceFlag({ ticket }: { ticket: SimilarTicket }) {
  if (ticket.place === "active_sprint") {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-950">
          In progress
        </span>
        {ticket.sprintName ? <span className="text-xs text-[var(--muted)]">{ticket.sprintName}</span> : null}
      </span>
    );
  }
  return <span className="text-xs text-[var(--muted)]">{placeLabel(ticket)}</span>;
}

function SimilarTicketButton({
  ticket,
  onOpen,
}: {
  ticket: SimilarTicket;
  onOpen: (ticket: SimilarTicket) => void;
}) {
  return (
    <button
      type="button"
      className="w-full rounded-md border border-[var(--border)] px-3 py-2 text-left hover:bg-[var(--surface)]"
      onClick={() => onOpen(ticket)}
    >
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-[var(--muted)]">#{ticket.number}</span>
        <TicketPlaceFlag ticket={ticket} />
      </span>
      <span className="mt-1 block text-sm font-medium text-[var(--ink)]">{ticket.title}</span>
      <span className="mt-1 block text-xs text-[var(--muted)]">
        {ticket.requestCount} {ticket.requestCount === 1 ? "request" : "requests"}
      </span>
    </button>
  );
}

export function IntakeForm() {
  const [workspaces, setWorkspaces] = useState<WorkspaceOption[]>([]);
  const [epics, setEpics] = useState<EpicOption[]>([]);
  const [submitterName, setSubmitterName] = useState("");
  const [submitterEmail, setSubmitterEmail] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [title, setTitle] = useState("");
  const [ticketType, setTicketType] = useState("story");
  const [epicId, setEpicId] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<IntakeFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [refining, setRefining] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [refinedHtml, setRefinedHtml] = useState<string | null>(null);
  const [similar, setSimilar] = useState<SimilarTicket[]>([]);
  const [epicTickets, setEpicTickets] = useState<SimilarTicket[]>([]);
  const [searchingSimilar, setSearchingSimilar] = useState(false);
  const [similarNote, setSimilarNote] = useState("Choose a workspace, then start typing a title.");
  const [preview, setPreview] = useState<SimilarTicket | null>(null);
  const [addendum, setAddendum] = useState("");
  const [modalMessage, setModalMessage] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ number: number; title: string } | null>(null);
  const [backlogBoard, setBacklogBoard] = useState<ConfirmationBacklog>(emptyBacklog);
  const [backlogNote, setBacklogNote] = useState("Loading the backlog.");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/intake/workspaces")
      .then(async (response) => {
        const body = (await response.json()) as { workspaces?: WorkspaceOption[]; error?: string };
        if (!response.ok) throw new Error(body.error || "Workspaces could not be loaded.");
        if (!cancelled) setWorkspaces(body.workspaces ?? []);
      })
      .catch((error: unknown) => {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : "Workspaces could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    fetch(`/api/intake/epics?workspaceId=${encodeURIComponent(workspaceId)}`)
      .then(async (response) => {
        const body = (await response.json()) as { epics?: EpicOption[] };
        if (!cancelled) setEpics(body.epics ?? []);
      })
      .catch(() => {
        if (!cancelled) setEpics([]);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  useEffect(() => {
    const hasQuery = Boolean(title.trim() || htmlToPlainText(description));
    if (!workspaceId || (!hasQuery && !epicId)) {
      const handleEmpty = window.setTimeout(() => {
        setSimilar([]);
        setEpicTickets([]);
        setSearchingSimilar(false);
        setSimilarNote(
          workspaceId
            ? "Start typing a title or description to look for similar tickets."
            : "Choose a workspace, then start typing a title.",
        );
      }, 0);
      return () => window.clearTimeout(handleEmpty);
    }
    let cancelled = false;
    const searching = window.setTimeout(() => setSearchingSimilar(true), 0);
    const handle = window.setTimeout(() => {
      fetch("/api/intake/similar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId, title, description, epicId }),
      })
        .then(async (response) => {
          if (cancelled) return;
          const body = (await response.json()) as {
            tickets?: SimilarTicket[];
            epicTickets?: SimilarTicket[];
            error?: string;
          };
          if (!response.ok) {
            setSimilar([]);
            setEpicTickets([]);
            setSearchingSimilar(false);
            setSimilarNote(body.error || "Similar tickets could not be searched.");
            return;
          }
          const tickets = body.tickets ?? [];
          const epicList = body.epicTickets ?? [];
          setSimilar(tickets);
          setEpicTickets(epicList);
          setSearchingSimilar(false);
          setSimilarNote(
            !hasQuery
              ? "Start typing a title or description to look for similar tickets."
              : tickets.length
                ? "These tickets may already cover this request. In progress means the work is in an active sprint."
                : epicList.length
                  ? "No other similar tickets. Backlog tickets in this epic are listed below."
                  : "No similar tickets found in the backlog or active sprints.",
          );
        })
        .catch(() => {
          if (cancelled) return;
          setSimilar([]);
          setEpicTickets([]);
          setSearchingSimilar(false);
          setSimilarNote("Similar tickets could not be searched.");
        });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(searching);
      window.clearTimeout(handle);
    };
  }, [workspaceId, title, description, epicId]);

  useEffect(() => {
    if (!confirmation || !workspaceId) return;
    let cancelled = false;
    const handle = window.setTimeout(() => {
      setBacklogNote("Loading the backlog.");
    }, 0);
    fetch(`/api/intake/backlog?workspaceId=${encodeURIComponent(workspaceId)}`)
      .then(async (response) => {
        const body = (await response.json()) as {
          unassigned?: SimilarTicket[];
          sprints?: SprintColumn[];
          error?: string;
        };
        if (!response.ok) throw new Error(body.error || "The backlog could not be loaded.");
        if (cancelled) return;
        const board = {
          unassigned: body.unassigned ?? [],
          sprints: body.sprints ?? [],
        };
        setBacklogBoard(board);
        const sprintCount = board.sprints.reduce((sum, sprint) => sum + sprint.tickets.length, 0);
        setBacklogNote(
          board.unassigned.length || sprintCount
            ? "The left list is the unassigned backlog. The right list is each upcoming sprint. Add a note or upvote an unassigned ticket."
            : "This workspace has no unassigned or sprint backlog tickets yet.",
        );
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setBacklogBoard(emptyBacklog);
        setBacklogNote(error instanceof Error ? error.message : "The backlog could not be loaded.");
      });
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [confirmation, workspaceId]);

  const descriptionText = useMemo(() => htmlToPlainText(description), [description]);
  const recommendations = useMemo(
    () => liveDraftRecommendations({ title, ticketType, description }),
    [title, ticketType, description],
  );
  const attachmentWarning = missingAttachmentWarning(descriptionText, files.length);
  const liveWarnings = [
    ...warnings.filter((warning) => !/attach/i.test(warning) || !attachmentWarning),
    ...(attachmentWarning ? [attachmentWarning] : []),
  ];

  function validate(): IntakeFieldErrors {
    const next: IntakeFieldErrors = {};
    if (!submitterName.trim()) next.submitterName = "Enter your name.";
    if (!submitterEmail.trim()) next.submitterEmail = "Enter your email.";
    else if (!isValidEmail(submitterEmail)) next.submitterEmail = "Enter a valid email address.";
    if (!workspaceId) next.workspaceId = "Choose a workspace.";
    if (!title.trim()) next.title = "Enter a ticket title.";
    else if (title.trim().length > TITLE_MAX) next.title = `Title can be at most ${TITLE_MAX} characters.`;
    if (!ticketType) next.ticketType = "Choose a ticket type.";
    if (!descriptionText) next.description = "Describe the work.";
    if (files.length > MAX_ATTACHMENTS) next.attachments = `Attach at most ${MAX_ATTACHMENTS} files.`;
    for (const file of files) {
      const problem = validateAttachment(file);
      if (problem) next.attachments = problem;
    }
    return next;
  }

  async function refine() {
    setFormError(null);
    if (!descriptionText) {
      setErrors((current) => ({ ...current, description: "Describe the work before refining it." }));
      return;
    }
    setRefining(true);
    try {
      const response = await fetch("/api/intake/refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          ticketType,
          description,
          attachmentCount: files.length,
        }),
      });
      const body = (await response.json()) as {
        error?: string;
        warnings?: string[];
        refinedHtml?: string;
      };
      if (!response.ok) {
        setFormError(body.error || "The draft could not be refined.");
        return;
      }
      setWarnings(body.warnings ?? []);
      setRefinedHtml(body.refinedHtml ?? "");
    } catch {
      setFormError("The draft could not be refined.");
    } finally {
      setRefining(false);
    }
  }

  async function submit() {
    const next = validate();
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;
    setPending(true);
    try {
      const data = new FormData();
      data.set("submitterName", submitterName);
      data.set("submitterEmail", submitterEmail);
      data.set("workspaceId", workspaceId);
      data.set("title", title);
      data.set("ticketType", ticketType);
      data.set("epicId", epicId);
      data.set("description", description);
      for (const file of files) data.append("attachments", file);
      const response = await fetch("/api/intake/tickets", { method: "POST", body: data });
      const body = (await response.json()) as {
        error?: string;
        errors?: IntakeFieldErrors;
        number?: number;
        title?: string;
      };
      if (!response.ok) {
        setErrors(body.errors ?? {});
        setFormError(body.error || "The ticket could not be created.");
        return;
      }
      setConfirmation({ number: body.number ?? 0, title: body.title ?? title });
    } catch {
      setFormError("The ticket could not be created.");
    } finally {
      setPending(false);
    }
  }

  async function submitAddendum() {
    if (!preview) return;
    setModalMessage(null);
    const response = await fetch(`/api/intake/tickets/${preview.id}/addendum`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId,
        submitterName,
        submitterEmail,
        body: addendum,
      }),
    });
    const body = (await response.json()) as { error?: string; requestCount?: number };
    if (!response.ok) {
      setModalMessage(body.error || "The addendum could not be saved.");
      return;
    }
    const requestCount = body.requestCount ?? preview.requestCount;
    setPreview({ ...preview, requestCount });
    setBacklogBoard((current) => withRequestCount(current, preview.id, requestCount));
    setAddendum("");
    setModalMessage("Your context was added to this ticket. You will get status emails.");
  }

  async function submitUpvote() {
    if (!preview) return;
    setModalMessage(null);
    const response = await fetch(`/api/intake/tickets/${preview.id}/upvote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspaceId, submitterName, submitterEmail }),
    });
    const body = (await response.json()) as {
      error?: string;
      requestCount?: number;
      alreadyUpvoted?: boolean;
    };
    if (!response.ok) {
      setModalMessage(body.error || "The upvote could not be saved.");
      return;
    }
    const requestCount = body.requestCount ?? preview.requestCount;
    setPreview({ ...preview, requestCount });
    setBacklogBoard((current) => withRequestCount(current, preview.id, requestCount));
    setModalMessage(
      body.alreadyUpvoted
        ? "You already upvoted this ticket. You are still subscribed to status emails."
        : "Your upvote was recorded. You will get status emails.",
    );
  }

  function openBacklogTicket(next: SimilarTicket) {
    setPreview(next);
    setModalMessage(null);
    setAddendum("");
  }

  if (confirmation) {
    return (
      <>
      <main className="mx-auto flex h-dvh w-full max-w-[90rem] flex-col gap-4 overflow-hidden px-6 py-6">
        <div className="shrink-0">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">Request received</h1>
          <p className="mt-2 text-sm text-[var(--ink)]">
            Ticket #{confirmation.number}: {confirmation.title}
          </p>
          <p className="mt-2 text-sm text-[var(--muted)]">
            We will email you when this ticket moves into an active sprint and when it is done.
          </p>
          <p className="mt-2 text-sm text-[var(--muted)]">{backlogNote}</p>
        </div>
        <div
          className="grid min-h-0 flex-1 overflow-hidden rounded-lg border border-[var(--border)] bg-white shadow-sm md:grid-cols-2"
          data-testid="confirmation-backlog-split"
        >
          <section
            aria-labelledby="confirmation-unassigned-heading"
            className="flex min-h-0 flex-col border-b border-[var(--border)] md:border-b-0 md:border-r"
          >
            <header className="shrink-0 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3">
              <h2 id="confirmation-unassigned-heading" className="text-base font-semibold text-[var(--ink)]">
                Unassigned backlog{" "}
                <span className="font-normal text-[var(--muted)]">({backlogBoard.unassigned.length})</span>
              </h2>
            </header>
            <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
              {backlogBoard.unassigned.map((ticket) => (
                <li key={ticket.id}>
                  <SimilarTicketButton ticket={ticket} onOpen={openBacklogTicket} />
                </li>
              ))}
              {backlogBoard.unassigned.length === 0 ? (
                <li className="px-1 py-8 text-center text-sm text-[var(--muted)]">
                  No unassigned backlog tickets.
                </li>
              ) : null}
            </ul>
          </section>
          <section
            aria-labelledby="confirmation-sprints-heading"
            className="flex min-h-0 flex-col bg-[var(--surface)]"
          >
            <header className="shrink-0 border-b border-[var(--border)] px-4 py-3">
              <h2 id="confirmation-sprints-heading" className="text-base font-semibold text-[var(--ink)]">
                Sprint backlog
              </h2>
              <p className="mt-0.5 text-xs text-[var(--muted)]">Newest sprint at the top.</p>
            </header>
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
              {backlogBoard.sprints.length === 0 ? (
                <p className="rounded-md border border-dashed border-[var(--border)] bg-white px-3 py-8 text-center text-sm text-[var(--muted)]">
                  No upcoming sprints yet.
                </p>
              ) : (
                backlogBoard.sprints.map((sprint) => (
                  <article
                    key={sprint.id}
                    className="shrink-0 overflow-hidden rounded-md border border-[var(--border)] bg-white"
                  >
                    <header className="bg-[var(--surface-2)] px-3 py-2">
                      <h3 className="text-sm font-semibold text-[var(--ink)]">
                        {sprint.name}{" "}
                        <span className="font-normal text-[var(--muted)]">({sprint.tickets.length})</span>
                      </h3>
                    </header>
                    <ul className="flex flex-col gap-2 p-2">
                      {sprint.tickets.map((ticket) => (
                        <li key={ticket.id}>
                          <SimilarTicketButton ticket={ticket} onOpen={openBacklogTicket} />
                        </li>
                      ))}
                      {sprint.tickets.length === 0 ? (
                        <li className="px-1 py-4 text-center text-xs text-[var(--muted)]">
                          No tickets in this sprint.
                        </li>
                      ) : null}
                    </ul>
                  </article>
                ))
              )}
            </div>
          </section>
        </div>
        <button
          type="button"
          className={`${primaryButtonClass} shrink-0`}
          onClick={() => {
            setConfirmation(null);
            setTitle("");
            setDescription("");
            setFiles([]);
            setRefinedHtml(null);
            setWarnings([]);
          }}
        >
          Submit another request
        </button>
      </main>
      {ticketPreview()}
      </>
    );
  }

  return (
    <main className="mx-auto flex w-full flex-col gap-4 px-4 py-8 lg:px-8">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-[var(--muted)]">
          Double the Donation
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--ink)]">
          Product ticket intake
        </h1>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Submit a product request. You do not need an account. Similar tickets from the backlog and active sprints appear on the right.
        </p>
      </div>

      {loadError ? (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {loadError}
        </p>
      ) : null}

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
        <form
          className="flex min-w-0 flex-col gap-4 rounded-lg border border-[var(--border)] bg-white p-5 shadow-sm"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="submitter-name" className={labelClass}>
                Submitter name
              </label>
              <input
                id="submitter-name"
                className={inputClass}
                value={submitterName}
                onChange={(event) => setSubmitterName(event.target.value)}
                autoComplete="name"
                required
              />
              {fieldError(errors, "submitterName")}
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="submitter-email" className={labelClass}>
                Submitter email
              </label>
              <input
                id="submitter-email"
                type="email"
                className={inputClass}
                value={submitterEmail}
                onChange={(event) => setSubmitterEmail(event.target.value)}
                autoComplete="email"
                required
              />
              {fieldError(errors, "submitterEmail")}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="workspace" className={labelClass}>
              Workspace
            </label>
            <select
              id="workspace"
              className={inputClass}
              value={workspaceId}
              onChange={(event) => {
                setWorkspaceId(event.target.value);
                setEpicId("");
                setEpics([]);
              }}
              required
            >
              <option value="">Choose a workspace</option>
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}
                </option>
              ))}
            </select>
            {fieldError(errors, "workspaceId")}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="ticket-title" className={labelClass}>
              Ticket title
            </label>
            <input
              id="ticket-title"
              className={inputClass}
              value={title}
              maxLength={TITLE_MAX}
              onChange={(event) => setTitle(event.target.value)}
              required
            />
            {fieldError(errors, "title")}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="ticket-type" className={labelClass}>
                Ticket type
              </label>
              <select
                id="ticket-type"
                className={inputClass}
                value={ticketType}
                onChange={(event) => setTicketType(event.target.value)}
                required
              >
                {TICKET_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {TICKET_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
              {fieldError(errors, "ticketType")}
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="epic" className={labelClass}>
                Epic <span className="font-normal text-[var(--muted)]">(optional)</span>
              </label>
              <select
                id="epic"
                className={inputClass}
                value={epicId}
                onChange={(event) => setEpicId(event.target.value)}
                disabled={!workspaceId}
              >
                <option value="">No epic</option>
                {epics.map((epic) => (
                  <option key={epic.id} value={epic.id}>
                    {epic.title}
                  </option>
                ))}
              </select>
              {fieldError(errors, "epicId")}
            </div>
          </div>

          {recommendations.length ? (
            <section aria-labelledby="recommendations-heading" className="flex flex-col gap-2">
              <h2 id="recommendations-heading" className="text-sm font-medium text-[var(--ink)]">
                Recommendations
              </h2>
              {recommendations.map((message) => (
                <p
                  key={message}
                  className="rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-950"
                >
                  {message}
                </p>
              ))}
            </section>
          ) : null}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="description" className={labelClass}>
              Description of work
            </label>
            <RichTextEditor
              id="description"
              value={description}
              onChange={setDescription}
              describedBy="description-help"
            />
            <p id="description-help" className="text-xs text-[var(--muted)]">
              Include the problem, the intended result, and any business value.
            </p>
            {fieldError(errors, "description")}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="attachments" className={labelClass}>
              Attachments <span className="font-normal text-[var(--muted)]">(optional)</span>
            </label>
            <input
              id="attachments"
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.doc,.docx,.txt,.csv,.xlsx"
              className="text-sm"
              onChange={(event) => setFiles(Array.from(event.target.files ?? []).slice(0, MAX_ATTACHMENTS))}
            />
            {files.length ? (
              <ul className="text-xs text-[var(--muted)]">
                {files.map((file) => (
                  <li key={`${file.name}-${file.size}`}>{file.name}</li>
                ))}
              </ul>
            ) : null}
            {fieldError(errors, "attachments")}
          </div>

          {liveWarnings.length ? (
            <div className="flex flex-col gap-2">
              {liveWarnings.map((warning) => (
                <p
                  key={warning}
                  role="status"
                  className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950"
                >
                  {warning}
                </p>
              ))}
            </div>
          ) : null}

          <div>
            <button type="button" className={secondaryButtonClass} onClick={() => void refine()} disabled={refining}>
              {refining ? "Refining…" : "Refine Ticket"}
            </button>
          </div>

          {refinedHtml !== null ? (
            <section aria-labelledby="compare-heading" className="flex flex-col gap-3">
              <h2 id="compare-heading" className="text-sm font-medium text-[var(--ink)]">
                Compare drafts
              </h2>
              <div className="grid min-w-0 gap-3 md:grid-cols-2">
                <div className="min-w-0 rounded-md border border-[var(--border)] p-3">
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[var(--muted)]">Your draft</p>
                  <div
                    className="break-words text-sm text-[var(--ink)] [&_a]:break-all [&_h2]:mt-2 [&_h2]:text-sm [&_h2]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
                    dangerouslySetInnerHTML={{ __html: sanitizeIntakeHtml(description) }}
                  />
                </div>
                <div className="min-w-0 rounded-md border border-[var(--border)] p-3">
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-[var(--muted)]">Refined draft</p>
                  <div
                  className="break-words text-sm text-[var(--ink)] [&_a]:break-all [&_h2]:mt-2 [&_h2]:text-sm [&_h2]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
                  dangerouslySetInnerHTML={{ __html: sanitizeIntakeHtml(refinedHtml) }}
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={primaryButtonClass}
                  onClick={() => {
                    setDescription(sanitizeIntakeHtml(refinedHtml));
                    setRefinedHtml(null);
                  }}
                >
                  Accept
                </button>
                <button type="button" className={secondaryButtonClass} onClick={() => setRefinedHtml(null)}>
                  Reject
                </button>
              </div>
            </section>
          ) : null}

          {formError ? (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
              {formError}
            </p>
          ) : null}

          <button type="submit" className={primaryButtonClass} disabled={pending}>
            {pending ? "Submitting…" : "Submit ticket"}
          </button>
        </form>

        <aside className="flex min-w-0 flex-col gap-5 rounded-lg border border-[var(--border)] bg-white p-5 shadow-sm" aria-labelledby="similar-heading">
          <section className="flex flex-col gap-3" aria-labelledby="similar-heading">
            <h2 id="similar-heading" className="text-base font-medium text-[var(--ink)]">
              Similar tickets
            </h2>
            <p className="text-sm text-[var(--muted)]">{similarNote}</p>
            <ul className="flex flex-col gap-2">
              {similar.map((ticket) => (
                <li key={ticket.id}>
                  <SimilarTicketButton
                    ticket={ticket}
                    onOpen={(next) => {
                      setPreview(next);
                      setModalMessage(null);
                      setAddendum("");
                    }}
                  />
                </li>
              ))}
            </ul>
          </section>
          {epicId ? (
            <section className="flex flex-col gap-3 border-t border-[var(--border)] pt-4" aria-labelledby="epic-tickets-heading">
              <h2 id="epic-tickets-heading" className="text-base font-medium text-[var(--ink)]">
                Tickets in {epics.find((epic) => epic.id === epicId)?.title ?? "this epic"}
              </h2>
              <p className="text-sm text-[var(--muted)]">
                {searchingSimilar && epicTickets.length === 0
                  ? "Looking for backlog tickets in this epic."
                  : epicTickets.length
                    ? "Backlog tickets already in this epic."
                    : "No backlog tickets are in this epic yet."}
              </p>
              <ul className="flex flex-col gap-2">
                {epicTickets.map((ticket) => (
                  <li key={ticket.id}>
                    <SimilarTicketButton
                      ticket={ticket}
                      onOpen={(next) => {
                        setPreview(next);
                        setModalMessage(null);
                        setAddendum("");
                      }}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>

      {ticketPreview()}
    </main>
  );

  function ticketPreview() {
    if (!preview) return null;
    return (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" role="presentation">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="preview-heading"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white p-5 shadow-lg"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 id="preview-heading" className="text-lg font-semibold text-[var(--ink)]">
                #{preview.number} {preview.title}
              </h2>
              <button type="button" className={secondaryButtonClass} onClick={() => setPreview(null)}>
                Close
              </button>
            </div>
            <div className="mt-2">
              <TicketPlaceFlag ticket={preview} />
            </div>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {preview.requestCount} {preview.requestCount === 1 ? "request" : "requests"}
            </p>
            <div
              className="mt-3 break-words text-sm text-[var(--ink)] [&_a]:break-all [&_h2]:mt-2 [&_h2]:font-semibold [&_h3]:mt-2 [&_h3]:font-medium [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
              dangerouslySetInnerHTML={{
                __html: preview.description
                  ? sanitizeIntakeHtml(preview.description)
                  : "<p>No description.</p>",
              }}
            />
            {preview.place === "unassigned_backlog" ? (
              <>
                <div className="mt-4 flex flex-col gap-2">
                  <label htmlFor="addendum" className={labelClass}>
                    Addendum
                  </label>
                  <textarea
                    id="addendum"
                    className={inputClass}
                    rows={4}
                    value={addendum}
                    onChange={(event) => setAddendum(event.target.value)}
                    placeholder="Add your context to this existing ticket"
                  />
                </div>
                {modalMessage ? (
                  <p role="status" className="mt-3 text-sm text-[var(--ink)]">
                    {modalMessage}
                  </p>
                ) : null}
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" className={primaryButtonClass} onClick={() => void submitAddendum()}>
                    Add to this Ticket
                  </button>
                  <button type="button" className={secondaryButtonClass} onClick={() => void submitUpvote()}>
                    Upvote this Ticket
                  </button>
                </div>
              </>
            ) : (
              <p className="mt-4 text-sm text-[var(--ink)]">
                {preview.place === "active_sprint"
                  ? "This ticket is already in progress on an active sprint. Read it before you submit a new request."
                  : preview.place === "sprint_backlog"
                    ? "This ticket is already in a sprint backlog. Read it before you submit a new request."
                    : "This ticket is already in the backlog. You can add context or upvote a ticket that is still unassigned."}
              </p>
            )}
          </div>
        </div>
    );
  }
}
