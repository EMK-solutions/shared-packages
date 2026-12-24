// The build checks the types of the package here.
import { type AccountAccess, canManageOrganization } from "@emk/accounts/core/account-access";

const organizationOwner: AccountAccess = { organizationRole: "owner", workspaceRole: null };

export const ownerManagesOrganization: boolean = canManageOrganization(organizationOwner);
