import { isOrganizationRole, isWorkspaceRole, type OrganizationRole, type WorkspaceRole } from "./roles";

/** What a person holds in one organization and one workspace. It gives no right to the data of a product. */
export interface AccountAccess {
  organizationRole: OrganizationRole | null;
  workspaceRole: WorkspaceRole | null;
}

/** Unknown role text grants nothing. */
export function accountAccessFromRoles(input: {
  organizationRole: string | null;
  workspaceRole: string | null;
}): AccountAccess {
  return {
    organizationRole:
      input.organizationRole && isOrganizationRole(input.organizationRole) ? input.organizationRole : null,
    workspaceRole: input.workspaceRole && isWorkspaceRole(input.workspaceRole) ? input.workspaceRole : null,
  };
}

/** Any workspace role, also a guest. */
export function canReadWorkspace(access: AccountAccess): boolean {
  return access.workspaceRole !== null;
}

/** An admin or a member, not a guest. */
export function isWorkspaceMember(access: AccountAccess): boolean {
  return access.workspaceRole === "admin" || access.workspaceRole === "member";
}

export function canManageWorkspace(access: AccountAccess): boolean {
  return access.workspaceRole === "admin";
}

export function canManageOrganization(access: AccountAccess): boolean {
  return access.organizationRole === "owner" || access.organizationRole === "admin";
}

export function canDeleteOrganization(access: AccountAccess): boolean {
  return access.organizationRole === "owner";
}
