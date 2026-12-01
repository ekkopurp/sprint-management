export const STAGE_NAME_MAX = 40;

export function parseStageName(
  raw: string,
): { ok: true; name: string } | { ok: false; error: string } {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "Give the stage a name." };
  if (name.length > STAGE_NAME_MAX) {
    return { ok: false, error: `The stage name can be at most ${STAGE_NAME_MAX} characters.` };
  }
  return { ok: true, name };
}

/** New order of stage ids after moving `id` one place up or down; null if it cannot move. */
export function moveStageId(
  ids: readonly string[],
  id: string,
  direction: "up" | "down",
): string[] | null {
  const index = ids.indexOf(id);
  if (index === -1) return null;
  const target = direction === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= ids.length) return null;
  const next = [...ids];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
