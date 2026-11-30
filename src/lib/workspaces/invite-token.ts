import { createHash, randomBytes } from "node:crypto";

/** Server-only. Raw token is shown once in the invite link; only the hash is stored. */
export function generateInviteToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Must match public.hash_invite_token() in the Phase 2 migration. */
export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
