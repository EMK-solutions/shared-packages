import { describe, expect, it } from "vitest";
import { isOrganizationRole, isWorkspaceRole, ORGANIZATION_ROLES, WORKSPACE_ROLES } from "./roles";

describe("isOrganizationRole", () => {
  it.each(ORGANIZATION_ROLES)("accepts %s", (role) => {
    expect(isOrganizationRole(role)).toBe(true);
  });

  it.each(["superuser", "", "Owner", "guest"])("refuses %j", (role) => {
    expect(isOrganizationRole(role)).toBe(false);
  });
});

describe("isWorkspaceRole", () => {
  it.each(WORKSPACE_ROLES)("accepts %s", (role) => {
    expect(isWorkspaceRole(role)).toBe(true);
  });

  it.each(["superuser", "", "Admin", "owner"])("refuses %j", (role) => {
    expect(isWorkspaceRole(role)).toBe(false);
  });
});
