/**
 * Only allow same-site relative paths after login/signup (blocks `//evil.com`,
 * `https://…`, and backslash tricks).
 */
export function safeNextPath(
  value: string | null | undefined,
  fallback = "/home",
): string {
  if (!value) return fallback;
  if (!value.startsWith("/")) return fallback;
  if (value.startsWith("//") || value.includes("\\")) return fallback;
  return value;
}
