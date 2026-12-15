import { describe, expect, it } from "vitest";
import {
  accessSummary,
  filterDirectoryUsers,
  workspacesAvailableToGrant,
} from "@/lib/admin/directory";

const people = [
  {
    email: "ada@example.com",
    display_name: "Ada Lovelace",
    is_super_admin: true,
    memberships: [
      { workspace_id: "w1", workspace_name: "Platform", role: "admin" as const },
      { workspace_id: "w2", workspace_name: "Giving", role: "view" as const },
    ],
  },
  {
    email: "grace@example.com",
    display_name: null,
    is_super_admin: false,
    memberships: [{ workspace_id: "w1", workspace_name: "Platform", role: "edit" as const }],
  },
  {
    email: "new@example.com",
    display_name: "New Person",
    is_super_admin: false,
    memberships: [],
  },
];

describe("accessSummary", () => {
  it("describes no access, one permission, and mixed permissions", () => {
    expect(accessSummary([])).toBe("No workspace access");
    expect(accessSummary([{ role: "admin" }])).toBe("1 workspace · Admin");
    expect(accessSummary([{ role: "admin" }, { role: "admin" }, { role: "view" }])).toBe(
      "3 workspaces · Admin in 2, View",
    );
  });
});

describe("workspacesAvailableToGrant", () => {
  it("hides workspaces the person already belongs to", () => {
    const workspaces = [
      { id: "w1", name: "Platform" },
      { id: "w2", name: "Giving" },
    ];
    expect(
      workspacesAvailableToGrant(workspaces, [{ workspace_id: "w1" }]).map((w) => w.id),
    ).toEqual(["w2"]);
  });
});

describe("filterDirectoryUsers", () => {
  it("matches name, email, and workspace, and applies the access filters", () => {
    expect(filterDirectoryUsers(people, "giving", "all").map((p) => p.email)).toEqual([
      "ada@example.com",
    ]);
    expect(filterDirectoryUsers(people, "GRACE", "all").map((p) => p.email)).toEqual([
      "grace@example.com",
    ]);
    expect(filterDirectoryUsers(people, "", "super-admins").map((p) => p.email)).toEqual([
      "ada@example.com",
    ]);
    expect(filterDirectoryUsers(people, "person", "no-access").map((p) => p.email)).toEqual([
      "new@example.com",
    ]);
    expect(filterDirectoryUsers(people, "platform", "no-access")).toEqual([]);
  });
});
