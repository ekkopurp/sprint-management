import { describe, expect, it } from "vitest";
import {
  canAdmin,
  canArchiveWorkspace,
  canComment,
  canEditTickets,
  canManageMembers,
  isWorkspaceRole,
  wouldRemoveLastAdmin,
} from "@/lib/rbac";

describe("role permissions", () => {
  it("admin can do everything", () => {
    expect(canAdmin("admin")).toBe(true);
    expect(canManageMembers("admin")).toBe(true);
    expect(canArchiveWorkspace("admin")).toBe(true);
    expect(canEditTickets("admin")).toBe(true);
  });
  it("edit can change tickets but not members or archive", () => {
    expect(canEditTickets("edit")).toBe(true);
    expect(canComment("edit")).toBe(true);
    expect(canManageMembers("edit")).toBe(false);
    expect(canArchiveWorkspace("edit")).toBe(false);
  });
  it("view can comment but not edit, manage, or archive", () => {
    expect(canComment("view")).toBe(true);
    expect(canEditTickets("view")).toBe(false);
    expect(canManageMembers("view")).toBe(false);
    expect(canArchiveWorkspace("view")).toBe(false);
  });
  it("non-members have no access", () => {
    expect(canComment(null)).toBe(false);
    expect(canManageMembers(undefined)).toBe(false);
  });
  it("validates role strings", () => {
    expect(isWorkspaceRole("admin")).toBe(true);
    expect(isWorkspaceRole("owner")).toBe(false);
    expect(isWorkspaceRole(undefined)).toBe(false);
  });
});

describe("wouldRemoveLastAdmin", () => {
  const solo = [
    { id: "a", role: "admin" as const },
    { id: "b", role: "edit" as const },
  ];
  const two = [...solo, { id: "c", role: "admin" as const }];

  it("blocks demoting or removing the only admin", () => {
    expect(wouldRemoveLastAdmin(solo, "a", "edit")).toBe(true);
    expect(wouldRemoveLastAdmin(solo, "a", null)).toBe(true);
  });
  it("allows it when another admin exists", () => {
    expect(wouldRemoveLastAdmin(two, "a", "view")).toBe(false);
    expect(wouldRemoveLastAdmin(two, "a", null)).toBe(false);
  });
  it("ignores non-admins and unchanged admin role", () => {
    expect(wouldRemoveLastAdmin(solo, "b", null)).toBe(false);
    expect(wouldRemoveLastAdmin(solo, "a", "admin")).toBe(false);
  });
});
