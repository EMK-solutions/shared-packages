import { describe, expect, it } from "vitest";
import {
  accountAccessFromRoles,
  canDeleteOrganization,
  canManageOrganization,
  canManageWorkspace,
  canReadWorkspace,
  isWorkspaceMember,
  type AccountAccess,
} from "./account-access";

function rulesOf(access: AccountAccess): Record<string, boolean> {
  return {
    read: canReadWorkspace(access),
    member: isWorkspaceMember(access),
    manageWorkspace: canManageWorkspace(access),
    manageOrganization: canManageOrganization(access),
    deleteOrganization: canDeleteOrganization(access),
  };
}

const NOTHING = { read: false, member: false, manageWorkspace: false, manageOrganization: false, deleteOrganization: false };

describe("the rules", () => {
  // organization role, workspace role, read, member, manage workspace, manage organization, delete organization
  it.each([
    ["owner", "admin", true, true, true, true, true],
    ["owner", "member", true, true, false, true, true],
    ["owner", "guest", true, false, false, true, true],
    ["owner", null, false, false, false, true, true],
    ["admin", "admin", true, true, true, true, false],
    ["admin", "member", true, true, false, true, false],
    ["admin", "guest", true, false, false, true, false],
    ["admin", null, false, false, false, true, false],
    ["member", "admin", true, true, true, false, false],
    ["member", "member", true, true, false, false, false],
    ["member", "guest", true, false, false, false, false],
    ["member", null, false, false, false, false, false],
    [null, "admin", true, true, true, false, false],
    [null, "member", true, true, false, false, false],
    [null, "guest", true, false, false, false, false],
    [null, null, false, false, false, false, false],
  ] as const)(
    "organization %s, workspace %s",
    (organizationRole, workspaceRole, read, member, manageWorkspace, manageOrganization, deleteOrganization) => {
      const access = accountAccessFromRoles({ organizationRole, workspaceRole });
      expect(access).toEqual({ organizationRole, workspaceRole });
      expect(rulesOf(access)).toEqual({ read, member, manageWorkspace, manageOrganization, deleteOrganization });
    },
  );

  it("accepts an object with more fields", () => {
    const access = { organizationRole: null, workspaceRole: "member", teamRole: "lead" } as const;
    expect(rulesOf(access)).toEqual({ ...NOTHING, read: true, member: true });
  });
});

describe("accountAccessFromRoles", () => {
  it.each([
    ["superuser", "superuser"],
    ["", ""],
    ["Owner", "Admin"],
    ["guest", "owner"],
  ])("gives nothing for the unknown roles %j and %j", (organizationRole, workspaceRole) => {
    const access = accountAccessFromRoles({ organizationRole, workspaceRole });
    expect(access).toEqual({ organizationRole: null, workspaceRole: null });
    expect(rulesOf(access)).toEqual(NOTHING);
  });

  it("keeps the known role beside an unknown one", () => {
    expect(accountAccessFromRoles({ organizationRole: "guest", workspaceRole: "guest" })).toEqual({
      organizationRole: null,
      workspaceRole: "guest",
    });
  });
});
