import { describe, expect, it } from "vitest";
import {
  INVITE_TTL_DAYS,
  buildInviteUrl,
  effectiveInviteStatus,
  inviteErrorMessage,
  inviteExpiresAt,
  isValidEmail,
  normalizeEmail,
} from "@/lib/workspaces/invites";
import {
  generateInviteToken,
  hashInviteToken,
} from "@/lib/workspaces/invite-token";

describe("invite email helpers", () => {
  it("normalizes case and whitespace", () => {
    expect(normalizeEmail("  Erin@Example.COM ")).toBe("erin@example.com");
  });
  it("validates emails", () => {
    expect(isValidEmail("a@b.co")).toBe(true);
    expect(isValidEmail("nope")).toBe(false);
    expect(isValidEmail("a b@c.com")).toBe(false);
  });
});

describe("invite expiry", () => {
  const now = new Date("2026-11-30T12:00:00Z");
  it("expires after the TTL (within 7–14 days)", () => {
    expect(INVITE_TTL_DAYS).toBeGreaterThanOrEqual(7);
    expect(INVITE_TTL_DAYS).toBeLessThanOrEqual(14);
    const days = (inviteExpiresAt(now).getTime() - now.getTime()) / 86_400_000;
    expect(days).toBe(INVITE_TTL_DAYS);
  });
  it("reports expired for stale pending invites only", () => {
    expect(
      effectiveInviteStatus({ status: "pending", expires_at: "2026-11-29T00:00:00Z" }, now),
    ).toBe("expired");
    expect(
      effectiveInviteStatus({ status: "pending", expires_at: "2026-12-05T00:00:00Z" }, now),
    ).toBe("pending");
    expect(
      effectiveInviteStatus({ status: "accepted", expires_at: "2026-11-01T00:00:00Z" }, now),
    ).toBe("accepted");
  });
});

describe("invite tokens", () => {
  it("generates unguessable url-safe tokens", () => {
    const a = generateInviteToken();
    const b = generateInviteToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it("hashes to sha256 hex (matches the SQL hash_invite_token)", () => {
    expect(hashInviteToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
  it("builds links without double slashes", () => {
    expect(buildInviteUrl("http://localhost:3000/", "T")).toBe(
      "http://localhost:3000/invite/T",
    );
  });
});

describe("inviteErrorMessage", () => {
  it("maps known codes and falls back otherwise", () => {
    expect(inviteErrorMessage("invite_expired")).toMatch(/expired/);
    expect(inviteErrorMessage("invite_email_mismatch")).toMatch(/different email/);
    expect(inviteErrorMessage("boom")).toMatch(/try again/);
  });
});
