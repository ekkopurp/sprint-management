const MAX_SLUG_LENGTH = 48;

/** "Team Rocket!" → "team-rocket". Falls back to "workspace" when nothing usable remains. */
export function slugify(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");
  return base || "workspace";
}

/** Adds a short suffix so a taken slug can be retried: "team" → "team-k3x9". */
export function slugWithSuffix(slug: string, suffix: string): string {
  const cleanSuffix = suffix.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 6);
  const room = MAX_SLUG_LENGTH - cleanSuffix.length - 1;
  return `${slug.slice(0, room).replace(/-+$/g, "")}-${cleanSuffix}`;
}

export function randomSlugSuffix(): string {
  return Math.random().toString(36).slice(2, 6).padEnd(4, "0");
}

export const WORKSPACE_NAME_MIN = 2;
export const WORKSPACE_NAME_MAX = 60;

export function validateWorkspaceName(raw: string): string | null {
  const name = raw.trim();
  if (name.length < WORKSPACE_NAME_MIN) {
    return `Workspace name must be at least ${WORKSPACE_NAME_MIN} characters.`;
  }
  if (name.length > WORKSPACE_NAME_MAX) {
    return `Workspace name must be ${WORKSPACE_NAME_MAX} characters or fewer.`;
  }
  return null;
}
