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

## Copy the SQL

The package has the SQL of the account tables as numbered files. The command `emk-accounts` copies them into the migrations of an app that uses the Supabase CLI. Install the package file of a [release](https://github.com/EMK-solutions/shared-packages/releases) in the app, then run this in the folder that holds `supabase/`:

```bash
pnpm exec emk-accounts copy
```

It prints the name of each new file, for example `20270104101500_emk_accounts_0001_accounts.sql`, and writes over no file. Commit the copies. For another folder than `supabase/migrations`, add `--dir <folder>`.

A copy must stay as released. Add the check to the lint script of the app:

```json
{
  "scripts": {
    "lint": "eslint . && emk-accounts check"
  }
}
```

`check` changes nothing. It fails when a copy is missing, repeated, changed or in the wrong order, or when the installed version does not have its file. Windows line ends are no change.

- **Upgrade:** install the new version and run `copy` again. It adds only the files that are new. When an existing copy has a problem, it copies nothing and says why.
- **Change something:** write a migration of your own. Do not edit a copy.
- **Change the time in the name:** you may do this until the copy is applied to a database, for example when another branch added a later migration. Keep everything after the time, and keep the copies in the order of their numbers.
