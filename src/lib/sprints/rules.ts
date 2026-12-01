import { isUuid } from "@/lib/tickets/options";
import { parseShortName } from "@/lib/tickets/validate";
import type { SprintStatus } from "@/types/database";

export const SPRINT_GOAL_MAX = 500;

export const SPRINT_STATUS_LABELS: Record<SprintStatus, string> = {
  planned: "Planned",
  active: "Active",
  completed: "Completed",
};

export type SprintInput = {
  name: string;
  goal: string | null;
  starts_on: string | null;
  ends_on: string | null;
};

type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

/** `YYYY-MM-DD` that is a real calendar date, or empty (null). */
export function parseDateInput(raw: string, label: string): Parsed<string | null> {
  const value = raw.trim();
  if (!value) return { ok: true, value: null };
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return { ok: false, error: `Enter the ${label} as a date.` };
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return { ok: false, error: `Enter a real date for the ${label}.` };
  }
  return { ok: true, value };
}

/** Validates the create / edit sprint form. `get` reads one form field as a string. */
export function parseSprintInput(get: (key: string) => string): Parsed<SprintInput> {
  const name = parseShortName(get("name"), "sprint");
  if (!name.ok) return { ok: false, error: name.error };

  const goal = get("goal").trim();
  if (goal.length > SPRINT_GOAL_MAX) {
    return { ok: false, error: `The sprint goal can be at most ${SPRINT_GOAL_MAX} characters.` };
  }

  const starts = parseDateInput(get("starts_on"), "start date");
  if (!starts.ok) return starts;
  const ends = parseDateInput(get("ends_on"), "end date");
  if (!ends.ok) return ends;
  if (starts.value && ends.value && ends.value < starts.value) {
    return { ok: false, error: "The end date cannot be before the start date." };
  }

  return {
    ok: true,
    value: {
      name: name.name,
      goal: goal || null,
      starts_on: starts.value,
      ends_on: ends.value,
    },
  };
}

export type CompleteChoice =
  | { unfinished: null; targetSprintId: null }
  | { unfinished: "backlog" | "leave"; targetSprintId: null }
  | { unfinished: "sprint"; targetSprintId: string };

/**
 * What the user picked in the complete-sprint prompt. `unfinishedCount` is how many tickets
 * the prompt showed: with none, no choice is needed; with some, the user must pick one
 * (nothing is ever decided for them).
 */
export function parseCompleteChoice(
  get: (key: string) => string,
  unfinishedCount: number,
): Parsed<CompleteChoice> {
  const choice = get("unfinished");
  if (unfinishedCount === 0 && !choice) {
    return { ok: true, value: { unfinished: null, targetSprintId: null } };
  }
  if (choice === "backlog" || choice === "leave") {
    return { ok: true, value: { unfinished: choice, targetSprintId: null } };
  }
  if (choice === "sprint") {
    const target = get("target_sprint_id");
    if (!isUuid(target)) return { ok: false, error: "Choose which sprint should get the unfinished tickets." };
    return { ok: true, value: { unfinished: "sprint", targetSprintId: target } };
  }
  return {
    ok: false,
    error: "Choose what to do with the unfinished tickets before completing the sprint.",
  };
}

/** Sprints that can receive tickets: planned or active, never the one being completed. */
export function otherOpenSprints<T extends { id: string; status: SprintStatus }>(
  sprints: readonly T[],
  currentId: string,
): T[] {
  return sprints.filter((s) => s.id !== currentId && s.status !== "completed");
}
