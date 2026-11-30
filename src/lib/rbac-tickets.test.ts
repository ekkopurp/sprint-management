import { describe, expect, it } from "vitest";
import { canAdmin, canComment, canEditTickets } from "@/lib/rbac";

describe("ticket permissions (Phase 3)", () => {
  it("lets admin and edit change tickets, not view", () => {
    expect(canEditTickets("admin")).toBe(true);
    expect(canEditTickets("edit")).toBe(true);
    expect(canEditTickets("view")).toBe(false);
    expect(canEditTickets(null)).toBe(false);
  });

  it("lets every member comment, but not outsiders", () => {
    expect(canComment("view")).toBe(true);
    expect(canComment("edit")).toBe(true);
    expect(canComment("admin")).toBe(true);
    expect(canComment(null)).toBe(false);
  });

  it("keeps admin-only powers admin-only", () => {
    expect(canAdmin("edit")).toBe(false);
    expect(canAdmin("admin")).toBe(true);
  });
});
