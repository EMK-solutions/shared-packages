# @emk/accounts

Organizations and workspaces for apps with [Supabase](https://supabase.com/docs): the roles of their members and what each role may do. It has no React and no Supabase client, so it works in a browser, on a server and in a script.

There is no release yet.

## Roles

| | Roles |
|---|---|
| Organization | `owner`, `admin`, `member` |
| Workspace | `admin`, `member`, `guest` |

```ts
import { accountAccessFromRoles, canManageWorkspace } from "@emk/accounts/core/account-access";

const access = accountAccessFromRoles({ organizationRole: "member", workspaceRole: "admin" });
canManageWorkspace(access); // true
```

| Rule | True for |
|---|---|
| `canReadWorkspace` | Every workspace role, also a guest |
| `isWorkspaceMember` | A workspace admin or member, not a guest |
| `canManageWorkspace` | A workspace admin |
| `canManageOrganization` | An organization owner or admin |
| `canDeleteOrganization` | An organization owner |

- A role that the package does not know gives nothing.
- A role in the organization gives no role in its workspaces: an owner without a workspace role cannot read the workspace.
- No role gives a right to the data of an app. Each app decides that.
