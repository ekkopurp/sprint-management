"use client";

import { Fragment, useEffect, useId, useRef, useState } from "react";
import {
  assigneesForTicket,
  BacklogTicketPreview,
} from "@/components/backlog/backlog-ticket-preview";
import { TagPicker } from "@/components/backlog/tag-picker";
import { SprintGroupFilterBar } from "@/components/sprint-groups/sprint-group-filter";
import { ModalShell } from "@/components/ui/modal-shell";
import { inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui/styles";
import { filterBySprintGroup, type SprintGroupFilter } from "@/lib/sprint-groups/rules";
import { nextTagColor } from "@/lib/tickets/tags";
import {
  applyBacklogMove,
  buildPlannedColumns,
  dropBeforeId,
  generalBacklogTickets,
  sprintDurationLabel,
  type BacklogMove,
} from "@/lib/backlog/columns";
import type {
  BacklogTicket,
  MemberRow,
  SprintGroupOption,
  SprintRecord,
  TagOption,
} from "@/types/app";
import type { TicketPriority, TicketType } from "@/types/database";

const DEMO_MEMBERS: MemberRow[] = [
  {
    id: "m1",
    user_id: "u-erin",
    role: "admin",
    created_at: "2026-11-01T00:00:00Z",
    email: "erin@example.com",
    display_name: "Erin Lavender",
    avatar_url: null,
  },
  {
    id: "m2",
    user_id: "u-eric",
    role: "edit",
    created_at: "2026-11-01T00:00:00Z",
    email: "eric@example.com",
    display_name: "Eric Caspary",
    avatar_url: null,
  },
  {
    id: "m3",
    user_id: "u-megan",
    role: "edit",
    created_at: "2026-11-01T00:00:00Z",
    email: "megan@example.com",
    display_name: "Megan Espina",
    avatar_url: "/demo-avatars/megan.svg",
  },
];

const DEMO_TAGS: TagOption[] = [
  { id: "tag-frontend", name: "frontend", color: "#2563eb" },
  { id: "tag-wgi", name: "Workplace Giving", color: "#0d9488" },
  { id: "tag-ops", name: "ops", color: "#d97706" },
  { id: "tag-freeze", name: "code-freeze", color: "#dc2626" },
];

const DEMO_SPRINTS: SprintRecord[] = [
  {
    id: "sp-future",
    name: "2/18/27 - 3/3/27",
    goal: null,
    status: "planned",
    starts_on: "2027-02-18",
    ends_on: "2027-03-03",
    created_at: "2026-12-02T12:00:00Z",
  },
  {
    id: "sp-freeze",
    name: "[Code Freeze] 12/10/26 - 12/23/26",
    goal: null,
    status: "planned",
    starts_on: "2026-12-10",
    ends_on: "2026-12-23",
    created_at: "2026-12-01T12:00:00Z",
  },
  {
    id: "sp-next",
    name: "11/26/26 - 12/9/26",
    goal: null,
    status: "planned",
    starts_on: "2026-11-26",
    ends_on: "2026-12-09",
    created_at: "2026-11-20T12:00:00Z",
  },
];

function seedTicket(opts: {
  id: string;
  number: number;
  title: string;
  sprint_id: string | null;
  assignee_ids?: string[];
  ticket_type?: TicketType;
  priority?: TicketPriority;
  tag_ids?: string[];
  sprint_group_ids?: string[];
}): BacklogTicket {
  return {
    id: opts.id,
    number: opts.number,
    title: opts.title,
    description: null,
    ticket_type: opts.ticket_type ?? "story",
    priority: opts.priority ?? "medium",
    size: "m",
    points: 21,
    stage_id: "st-todo",
    sprint_id: opts.sprint_id,
    epic_id: null,
    assignee_ids: opts.assignee_ids ?? [],
    reporter_id: "u-erin",
    position: opts.number * 1024,
    archived_at: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    tag_ids: opts.tag_ids ?? [],
    sprint_group_ids: opts.sprint_group_ids ?? [],
  };
}

const SEED_TICKETS: BacklogTicket[] = [
  seedTicket({
    id: "t1",
    number: 12985,
    title: "Persist selected rows when adding new filters to table",
    sprint_id: null,
    assignee_ids: ["u-erin", "u-eric", "u-megan"],
    ticket_type: "story",
    priority: "high",
    tag_ids: ["tag-frontend", "tag-wgi"],
    sprint_group_ids: ["11111111-1111-4111-8111-111111111101"],
  }),
  seedTicket({
    id: "t2",
    number: 12980,
    title: "Fix empty state on workspace switcher",
    sprint_id: null,
    assignee_ids: ["u-eric"],
    ticket_type: "bug",
    priority: "medium",
    tag_ids: ["tag-frontend"],
    sprint_group_ids: ["11111111-1111-4111-8111-111111111102"],
  }),
  seedTicket({
    id: "t3",
    number: 12970,
    title: "Document invite expiry cron for ops",
    sprint_id: null,
    assignee_ids: [],
    ticket_type: "task",
    priority: "low",
    tag_ids: ["tag-ops"],
  }),
  seedTicket({
    id: "t4",
    number: 12801,
    title: "Code freeze checklist for Giving Tuesday",
    sprint_id: "sp-freeze",
    assignee_ids: ["u-erin", "u-megan"],
    ticket_type: "task",
    priority: "high",
    tag_ids: ["tag-freeze", "tag-ops"],
    sprint_group_ids: ["11111111-1111-4111-8111-111111111101"],
  }),
  seedTicket({
    id: "t5",
    number: 12790,
    title: "Lock deploy pipeline during freeze window",
    sprint_id: "sp-freeze",
    assignee_ids: ["u-megan"],
    ticket_type: "bug",
    priority: "medium",
    tag_ids: ["tag-freeze"],
    sprint_group_ids: [
      "11111111-1111-4111-8111-111111111101",
      "11111111-1111-4111-8111-111111111102",
    ],
  }),
  seedTicket({
    id: "t6",
    number: 12600,
    title: "Board WIP indicator polish",
    sprint_id: "sp-next",
    assignee_ids: ["u-eric"],
    ticket_type: "story",
    priority: "low",
    tag_ids: ["tag-frontend"],
    sprint_group_ids: ["11111111-1111-4111-8111-111111111102"],
  }),
];

const DEMO_GROUPS: SprintGroupOption[] = [
  { id: "11111111-1111-4111-8111-111111111101", name: "Platform", archived: false },
  { id: "11111111-1111-4111-8111-111111111102", name: "Growth", archived: false },
];

/**
 * Local fixture of the split Backlog (no Supabase). For Try Live / recordings when
 * workspace secrets are not available in this VM. Drag and Start update in-memory only.
 */
export function BacklogSplitDemo() {
  const [tickets, setTickets] = useState(SEED_TICKETS);
  const [sprints, setSprints] = useState(DEMO_SPRINTS);
  const [tags, setTags] = useState(DEMO_TAGS);
  const [canEdit, setCanEdit] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [group, setGroup] = useState<SprintGroupFilter>("any");
  const [menuOpen, setMenuOpen] = useState(false);
  const [modal, setModal] = useState<"ticket" | "sprint" | null>(null);
  const nextNumber = useRef(12986);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [menuOpen]);

  function addTicket(
    title: string,
    assigneeIds: string[],
    tagIds: string[],
    newTags: { name: string; color: string }[],
    keepOpen: boolean,
  ) {
    const number = nextNumber.current++;
    const createdIds: string[] = [];
    if (newTags.length) {
      const next = [...tags];
      for (const draft of newTags) {
        const existing = next.find(
          (t) => t.name.toLowerCase() === draft.name.toLowerCase(),
        );
        if (existing) {
          createdIds.push(existing.id);
          continue;
        }
        const id = `tag-new-${number}-${createdIds.length}`;
        createdIds.push(id);
        next.push({
          id,
          name: draft.name,
          color: draft.color || nextTagColor(next.length),
        });
      }
      setTags(next);
    }
    setTickets((prev) => [
      seedTicket({
        id: `t-new-${number}`,
        number,
        title: title.trim() || `New ticket ${number}`,
        sprint_id: null,
        assignee_ids: assigneeIds,
        tag_ids: [...tagIds, ...createdIds],
        ticket_type: "task",
        priority: "medium",
      }),
      ...prev,
    ]);
    if (!keepOpen) setModal(null);
  }

  function addSprint(name: string, keepOpen: boolean) {
    const id = `sp-new-${Date.now()}`;
    setSprints((prev) => [
      {
        id,
        name: name.trim() || "New sprint",
        goal: null,
        status: "planned",
        starts_on: null,
        ends_on: null,
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
    if (!keepOpen) setModal(null);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
        <strong>Fixture demo</strong> — sample data only. Drag works in memory.{" "}
        <button type="button" className="underline" onClick={() => setCanEdit((v) => !v)}>
          {canEdit ? "Switch to View role" : "Switch to Admin/Edit"}
        </button>
      </div>

      <div className="flex items-end gap-2 border-b border-[var(--border)]">
        <nav aria-label="Workspace" className="flex min-w-0 flex-1 gap-1">
          {["Overview", "Board", "Backlog", "Epics", "Settings"].map((label) => (
            <span
              key={label}
              className={`-mb-px border-b-2 px-3 py-2 text-sm ${
                label === "Backlog"
                  ? "border-[var(--accent)] font-medium text-[var(--ink)]"
                  : "border-transparent text-[var(--muted)]"
              }`}
            >
              {label}
            </span>
          ))}
        </nav>
        {canEdit ? (
          <div ref={menuRef} className="relative pb-1.5">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Create"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-white text-lg font-medium leading-none text-[var(--ink)] hover:bg-[var(--surface-2)]"
              onClick={() => setMenuOpen((o) => !o)}
            >
              +
            </button>
            {menuOpen ? (
              <ul
                role="menu"
                className="absolute right-0 top-full z-40 mt-1 min-w-[11rem] rounded-md border border-[var(--border)] bg-white py-1 shadow-lg"
              >
                <li role="none">
                  <button
                    type="button"
                    role="menuitem"
                    className="block w-full px-3 py-2 text-left text-sm hover:bg-[var(--surface-2)]"
                    onClick={() => {
                      setMenuOpen(false);
                      setModal("ticket");
                    }}
                  >
                    Create ticket
                  </button>
                </li>
                <li role="none">
                  <button
                    type="button"
                    role="menuitem"
                    className="block w-full px-3 py-2 text-left text-sm hover:bg-[var(--surface-2)]"
                    onClick={() => {
                      setMenuOpen(false);
                      setModal("sprint");
                    }}
                  >
                    Create sprint
                  </button>
                </li>
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>

      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[var(--ink)]">
          Backlog - Double the Donation
        </h1>
        <p className="mt-0.5 text-sm text-[var(--muted)]">
          Left: not in a sprint. Right: upcoming sprints. Use + in the tab bar to create.
        </p>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-expanded={filtersOpen}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-2)]"
          onClick={() => setFiltersOpen((v) => !v)}
        >
          Filter and sort
          <span className="text-[var(--muted)]" aria-hidden>
            {filtersOpen ? "▴" : "▾"}
          </span>
        </button>
      </div>
      {filtersOpen ? (
        <p className="rounded-md border border-[var(--border)] bg-white px-3 py-2 text-xs text-[var(--muted)]">
          Filters are a fixture placeholder in this demo — use the real Backlog page for live
          filtering.
        </p>
      ) : null}

      <SprintGroupFilterBar groups={DEMO_GROUPS} current={group} onSelect={setGroup} />

      <DemoSplitBoard
        tickets={filterBySprintGroup(tickets, group)}
        sprintGroups={DEMO_GROUPS}
        plannedSprints={sprints}
        members={DEMO_MEMBERS}
        tags={tags}
        canEdit={canEdit}
        onLocalMove={(move) => setTickets((prev) => applyBacklogMove(prev, move))}
        onStart={(sprintId) => setSprints((prev) => prev.filter((s) => s.id !== sprintId))}
      />

      <DemoTicketModal
        open={modal === "ticket"}
        members={DEMO_MEMBERS}
        tags={tags}
        onClose={() => setModal(null)}
        onSave={addTicket}
      />
      <DemoSprintModal
        open={modal === "sprint"}
        onClose={() => setModal(null)}
        onSave={addSprint}
      />
    </div>
  );
}

function DemoTicketModal({
  open,
  members,
  tags,
  onClose,
  onSave,
}: {
  open: boolean;
  members: MemberRow[];
  tags: TagOption[];
  onClose: () => void;
  onSave: (
    title: string,
    assigneeIds: string[],
    tagIds: string[],
    newTags: { name: string; color: string }[],
    keepOpen: boolean,
  ) => void;
}) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [pickerKey, setPickerKey] = useState(0);

  function submit(keepOpen: boolean) {
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);
    const title = String(data.get("title") ?? "");
    const assigneeIds = data.getAll("assignee_ids").map(String);
    const tagIds = data.getAll("tag_ids").map(String);
    const newNames = data.getAll("new_tag_names").map(String);
    const newColors = data.getAll("new_tag_colors").map(String);
    const newTags = newNames.map((name, i) => ({
      name,
      color: newColors[i] || nextTagColor(name),
    }));
    onSave(title, assigneeIds, tagIds, newTags, keepOpen);
    form.reset();
    setPickerKey((k) => k + 1);
  }

  return (
    <ModalShell open={open} title="Create ticket" onClose={onClose}>
      <form
        ref={formRef}
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit(false);
        }}
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${formId}-title`} className="text-sm font-medium">
            Title
          </label>
          <input
            id={`${formId}-title`}
            name="title"
            required
            className={inputClass}
            placeholder="Short summary of the work"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${formId}-description`} className="text-sm font-medium">
            Description <span className="font-normal text-[var(--muted)]">(optional)</span>
          </label>
          <textarea
            id={`${formId}-description`}
            name="description"
            rows={3}
            className={inputClass}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${formId}-type`} className="text-sm font-medium">
              Type
            </label>
            <select id={`${formId}-type`} name="ticket_type" defaultValue="task" className={inputClass}>
              <option value="story">Story</option>
              <option value="bug">Bug</option>
              <option value="task">Task</option>
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${formId}-priority`} className="text-sm font-medium">
              Priority
            </label>
            <select
              id={`${formId}-priority`}
              name="priority"
              defaultValue="medium"
              className={inputClass}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${formId}-size`} className="text-sm font-medium">
              Size
            </label>
            <select id={`${formId}-size`} name="size" defaultValue="" className={inputClass}>
              <option value="">Not estimated</option>
              <option value="s">S</option>
              <option value="m">M</option>
              <option value="l">L</option>
            </select>
          </div>
        </div>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="text-sm font-medium">
            Assignees <span className="font-normal text-[var(--muted)]">(optional)</span>
          </legend>
          <div className="flex max-h-36 flex-col gap-1.5 overflow-y-auto rounded-md border border-[var(--border)] px-3 py-2">
            {members.map((member) => (
              <label key={member.user_id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="assignee_ids" value={member.user_id} />
                {member.display_name}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">
            Tags <span className="font-normal text-[var(--muted)]">(optional)</span>
          </span>
          <TagPicker key={`${pickerKey}-${tags.length}`} availableTags={tags} />
        </div>
        <div className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
          <button
            type="button"
            className={primaryButtonClass}
            onClick={() => submit(false)}
          >
            Save and Close
          </button>
          <button
            type="button"
            className={secondaryButtonClass}
            onClick={() => submit(true)}
          >
            Save and Add Another
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function DemoSprintModal({
  open,
  onClose,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  onSave: (name: string, keepOpen: boolean) => void;
}) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);

  function submit(keepOpen: boolean) {
    const form = formRef.current;
    if (!form) return;
    const data = new FormData(form);
    onSave(String(data.get("name") ?? ""), keepOpen);
    form.reset();
  }

  return (
    <ModalShell open={open} title="Create upcoming sprint" onClose={onClose}>
      <form
        ref={formRef}
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          submit(false);
        }}
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${formId}-name`} className="text-sm font-medium">
            Upcoming sprint name
          </label>
          <input
            id={`${formId}-name`}
            name="name"
            required
            placeholder="2/18/27 - 3/3/27"
            className={inputClass}
          />
          <p className="text-xs text-[var(--muted)]">
            Use any name — date ranges work well. The sprint stays on Backlog until you press Start.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${formId}-starts`} className="text-sm font-medium">
              Start date <span className="font-normal text-[var(--muted)]">(optional)</span>
            </label>
            <input id={`${formId}-starts`} name="starts_on" type="date" className={inputClass} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${formId}-ends`} className="text-sm font-medium">
              End date <span className="font-normal text-[var(--muted)]">(optional)</span>
            </label>
            <input id={`${formId}-ends`} name="ends_on" type="date" className={inputClass} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-[var(--border)] pt-4">
          <button type="button" className={primaryButtonClass} onClick={() => submit(false)}>
            Save and Close
          </button>
          <button type="button" className={secondaryButtonClass} onClick={() => submit(true)}>
            Save and Add Another
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

function DemoSplitBoard({
  tickets,
  plannedSprints,
  members,
  tags,
  sprintGroups = [],
  canEdit,
  onLocalMove,
  onStart,
}: {
  tickets: BacklogTicket[];
  plannedSprints: SprintRecord[];
  members: MemberRow[];
  tags: TagOption[];
  sprintGroups?: SprintGroupOption[];
  canEdit: boolean;
  onLocalMove: (move: BacklogMove) => void;
  onStart: (sprintId: string) => void;
}) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [target, setTarget] = useState<{
    sprintId: string | null;
    beforeId: string | null;
  } | null>(null);
  const [openSprints, setOpenSprints] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(plannedSprints.map((s) => [s.id, true])),
  );

  const backlog = generalBacklogTickets(tickets);
  const columns = buildPlannedColumns(plannedSprints, tickets);
  const backlogPoints = backlog.reduce((sum, t) => sum + (t.points ?? 0), 0);

  function endDrag() {
    setDraggingId(null);
    setTarget(null);
  }

  function listHandlers(sprintId: string | null) {
    return {
      onDragOver: (event: React.DragEvent<HTMLElement>) => {
        if (!draggingId || !canEdit) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        if (sprintId) {
          setOpenSprints((prev) => (prev[sprintId] ? prev : { ...prev, [sprintId]: true }));
        }
        const cards = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>("[data-ticket-id]"),
        )
          .filter((el) => el.dataset.ticketId !== draggingId)
          .map((el) => {
            const rect = el.getBoundingClientRect();
            return {
              id: el.dataset.ticketId as string,
              top: rect.top,
              height: rect.height,
            };
          });
        const beforeId = dropBeforeId(cards, event.clientY);
        setTarget((prev) =>
          prev && prev.sprintId === sprintId && prev.beforeId === beforeId
            ? prev
            : { sprintId, beforeId },
        );
      },
      onDragLeave: (event: React.DragEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setTarget((prev) => (prev?.sprintId === sprintId ? null : prev));
        }
      },
      onDrop: (event: React.DragEvent<HTMLElement>) => {
        event.preventDefault();
        if (!draggingId || !canEdit) return;
        onLocalMove({
          ticketId: draggingId,
          sprintId,
          beforeTicketId: target?.sprintId === sprintId ? target.beforeId : null,
        });
        endDrag();
      },
    };
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section
        aria-label="General backlog"
        className="rounded-lg border border-[var(--border)] bg-[var(--surface)]"
      >
        <header className="border-b border-[var(--border)] px-3 py-2">
          <h2 className="text-sm font-medium text-[var(--ink)]">
            Backlog ({backlog.length})
            {backlogPoints ? (
              <span className="font-normal text-[var(--muted)]"> · {backlogPoints} pts</span>
            ) : null}
          </h2>
        </header>
        <ul className="flex min-h-24 flex-col gap-2 p-2" {...listHandlers(null)}>
          {backlog.map((ticketRow) => (
            <Fragment key={ticketRow.id}>
              {target?.sprintId === null && target.beforeId === ticketRow.id ? (
                <DropLine />
              ) : null}
              <BacklogTicketPreview
                workspaceSlug="demo"
                ticket={ticketRow}
                assignees={assigneesForTicket(ticketRow, members)}
                tags={tags}
                sprintGroups={sprintGroups}
                dragging={draggingId === ticketRow.id}
                draggable={canEdit}
                onDragStart={(id, event) => {
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", id);
                  setDraggingId(id);
                }}
                onDragEnd={endDrag}
              />
            </Fragment>
          ))}
          {target?.sprintId === null && target.beforeId === null ? <DropLine /> : null}
          {backlog.length === 0 ? (
            <li className="px-1 py-4 text-center text-xs text-[var(--muted)]">No tickets</li>
          ) : null}
        </ul>
      </section>

      <section aria-label="Upcoming sprints" className="flex flex-col gap-3">
        <h2 className="sr-only">Upcoming sprints</h2>
        <div className="flex flex-col gap-3">
          {columns.map((column) => {
            const open = openSprints[column.sprint.id] ?? true;
            const isTarget = target?.sprintId === column.sprint.id;
            const duration = sprintDurationLabel(
              column.sprint.starts_on,
              column.sprint.ends_on,
            );
            return (
              <article
                key={column.sprint.id}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)]"
              >
                <header className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] px-3 py-2">
                  <button
                    type="button"
                    className="text-left text-sm font-medium text-[var(--ink)] hover:underline"
                    aria-expanded={open}
                    onClick={() =>
                      setOpenSprints((prev) => ({
                        ...prev,
                        [column.sprint.id]: !open,
                      }))
                    }
                  >
                    {column.sprint.name} ({column.tickets.length})
                    {duration ? (
                      <span className="ml-1 font-normal text-[var(--muted)]">{duration}</span>
                    ) : null}
                    {column.points ? (
                      <span className="ml-1 font-normal text-[var(--muted)]">
                        · {column.points} pts
                      </span>
                    ) : null}
                  </button>
                  {canEdit ? (
                    <button
                      type="button"
                      className={secondaryButtonClass + " ml-auto py-1 text-xs"}
                      onClick={() => onStart(column.sprint.id)}
                    >
                      Start
                    </button>
                  ) : null}
                </header>
                {open || isTarget ? (
                  <ul
                    className={`flex min-h-16 flex-col gap-2 p-2 ${
                      isTarget ? "bg-[var(--accent)]/5" : ""
                    }`}
                    {...listHandlers(column.sprint.id)}
                  >
                    {column.tickets.map((ticketRow) => (
                      <Fragment key={ticketRow.id}>
                        {isTarget && target?.beforeId === ticketRow.id ? <DropLine /> : null}
                        <BacklogTicketPreview
                          workspaceSlug="demo"
                          ticket={ticketRow}
                          assignees={assigneesForTicket(ticketRow, members)}
                          tags={tags}
                          sprintGroups={sprintGroups}
                          dragging={draggingId === ticketRow.id}
                          draggable={canEdit}
                          onDragStart={(id, event) => {
                            event.dataTransfer.effectAllowed = "move";
                            event.dataTransfer.setData("text/plain", id);
                            setDraggingId(id);
                          }}
                          onDragEnd={endDrag}
                        />
                      </Fragment>
                    ))}
                    {isTarget && target?.beforeId === null ? <DropLine /> : null}
                    {column.tickets.length === 0 && !isTarget ? (
                      <li className="px-1 py-4 text-center text-xs text-[var(--muted)]">
                        No tickets — drag from the backlog
                      </li>
                    ) : null}
                  </ul>
                ) : null}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function DropLine() {
  return <li aria-hidden className="h-1 rounded bg-[var(--accent)]" />;
}
