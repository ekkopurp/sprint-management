import { parseDateInput } from "@/lib/sprints/rules";
import { isUuid } from "@/lib/tickets/options";
import { parseShortName } from "@/lib/tickets/validate";
import type { EpicOption, EpicTotals } from "@/types/app";

export const EPIC_DESCRIPTION_MAX = 5000;
export const ATTACH_TICKETS_MAX = 200;

/** Accent colours an epic can wear (stored as the hex value). */
export const EPIC_COLORS = [
  { value: "#0d9488", label: "Teal" },
  { value: "#2563eb", label: "Blue" },
  { value: "#7c3aed", label: "Violet" },
  { value: "#db2777", label: "Pink" },
  { value: "#dc2626", label: "Red" },
  { value: "#d97706", label: "Amber" },
  { value: "#16a34a", label: "Green" },
  { value: "#475569", label: "Slate" },
] as const;

export function isEpicColor(value: unknown): value is (typeof EPIC_COLORS)[number]["value"] {
  return typeof value === "string" && EPIC_COLORS.some((c) => c.value === value);
}

export type EpicInput = {
  title: string;
  description: string | null;
  owner_id: string | null;
  target_date: string | null;
  color: string | null;
};

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

/** Validates the create / edit epic form. `get` reads one form field as a string. */
export function parseEpicInput(get: (key: string) => string): Parsed<EpicInput> {
  const title = parseShortName(get("title"), "epic");
  if (!title.ok) return { ok: false, error: title.error };

  const description = get("description").trim();
  if (description.length > EPIC_DESCRIPTION_MAX) {
    return {
      ok: false,
      error: `The epic description can be at most ${EPIC_DESCRIPTION_MAX} characters.`,
    };
  }

  const ownerRaw = get("owner_id").trim();
  if (ownerRaw && !isUuid(ownerRaw)) return { ok: false, error: "Choose a valid owner." };

  const target = parseDateInput(get("target_date"), "target date");
  if (!target.ok) return target;

  const color = get("color").trim().toLowerCase();
  if (color && !isEpicColor(color)) return { ok: false, error: "Choose a colour from the list." };

  return {
    ok: true,
    value: {
      title: title.name,
      description: description || null,
      owner_id: ownerRaw || null,
      target_date: target.value,
      color: color || null,
    },
  };
}

/** Ticket ids picked in the "add tickets" list: unique, valid, 1..ATTACH_TICKETS_MAX of them. */
export function parseTicketIds(values: readonly string[]): Parsed<string[]> {
  const ids = [...new Set(values.map((v) => v.trim()).filter(Boolean))];
  if (ids.length === 0) return { ok: false, error: "Choose at least one ticket to add." };
  if (!ids.every(isUuid)) {
    return { ok: false, error: "That selection was not understood. Reload the page and try again." };
  }
  if (ids.length > ATTACH_TICKETS_MAX) {
    return { ok: false, error: `Add at most ${ATTACH_TICKETS_MAX} tickets at a time.` };
  }
  return { ok: true, value: ids };
}

/** One row of the `epic_progress` database function. */
export type EpicProgressRow = {
  epic_id: string;
  ticket_count: number;
  done_count: number;
  points_total: number;
  points_done: number;
};

export const EMPTY_EPIC_TOTALS: EpicTotals = {
  tickets: 0,
  points: 0,
  doneTickets: 0,
  donePoints: 0,
};

export function toEpicTotals(row: EpicProgressRow | null | undefined): EpicTotals {
  if (!row) return EMPTY_EPIC_TOTALS;
  return {
    tickets: Number(row.ticket_count) || 0,
    points: Number(row.points_total) || 0,
    doneTickets: Number(row.done_count) || 0,
    donePoints: Number(row.points_done) || 0,
  };
}

/** Today as `YYYY-MM-DD` in UTC (target dates are plain dates). */
export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** An epic is overdue when its target date has passed and it still has unfinished work. */
export function isEpicOverdue(
  targetDate: string | null,
  totals: EpicTotals,
  today: string = todayIso(),
): boolean {
  if (!targetDate) return false;
  return targetDate < today && totals.tickets > totals.doneTickets;
}

/** "Checkout redesign" or "Checkout redesign (archived)". */
export function epicOptionLabel(epic: Pick<EpicOption, "title" | "archived">): string {
  return epic.archived ? `${epic.title} (archived)` : epic.title;
}

export type StageGroup<T> = {
  stage: { id: string; name: string; position: number; is_done: boolean };
  tickets: T[];
  points: number;
};

/** One group per stage (in stage order), each holding the tickets that sit in it. */
export function groupTicketsByStage<T extends { stage_id: string; points: number | null }>(
  stages: ReadonlyArray<{ id: string; name: string; position: number; is_done: boolean }>,
  tickets: readonly T[],
): StageGroup<T>[] {
  return [...stages]
    .sort((a, b) => a.position - b.position)
    .map((stage) => {
      const inStage = tickets.filter((t) => t.stage_id === stage.id);
      return {
        stage,
        tickets: inStage,
        points: inStage.reduce((sum, t) => sum + (t.points ?? 0), 0),
      };
    });
}
