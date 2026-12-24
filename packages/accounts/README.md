# @emk/accounts

Organizations and workspaces for apps with [Supabase](https://supabase.com/docs): the roles of their members, what each role may do, and the SQL of the tables. It has no React and no Supabase client, so the roles work in a browser, on a server and in a script.

## Install

```bash
pnpm add https://github.com/EMK-solutions/shared-packages/releases/download/accounts-v0.1.0/emk-accounts-0.1.0.tgz
```

It has no dependencies and no peers.

| Import | Holds |
|---|---|
| `@emk/accounts/core/roles` | The roles, their types, and the checks `isOrganizationRole` and `isWorkspaceRole` |
| `@emk/accounts/core/account-access` | `accountAccessFromRoles` and the rules below |

The SQL comes through the command `emk-accounts`. See [Copy the SQL](#copy-the-sql).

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

The package has the SQL of the account tables as numbered files. The command `emk-accounts` copies them into the migrations of an app that uses the Supabase CLI. Run this in the folder that holds `supabase/`:

```bash
pnpm exec emk-accounts copy
```

A new project has no `supabase/migrations` yet. Create the folder first.

The command prints the name of each new file, for example `20270104101500_emk_accounts_0001_accounts.sql`, and writes over no file. Commit the copies. For another folder than `supabase/migrations`, add `--dir <folder>`.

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

## What the SQL holds

It needs Postgres 17 with the roles and the schema `auth` of Supabase. An organization is a "tenant" in the database.

| Object | Purpose |
|---|---|
| `tenants`, `tenant_members` | The organizations and who belongs to them |
| `workspaces`, `workspace_members` | The workspaces of an organization and who belongs to them |
| `is_tenant_member(uuid)`, `is_workspace_member(uuid)` | Whether the signed-in person is a member. Use them in the policies of your own tables |
| `ensure_personal_workspace(uuid)` | Finds or creates the workspace of a person |
| `accounts_schema_differences()` | Lists what differs from the definition of the package |
| `set_tenants_updated_at`, `set_workspaces_updated_at` | The triggers that keep `updated_at` right |

It also needs the function `update_updated_at_column()`. It creates it when it is missing, and never replaces it. When it is there and does something else, the file stops. Then change your function in a migration before the copy, so that its body is only this:

```sql
begin
  new.updated_at = now();
  return new;
end;
```

Upper case, white space and the settings of the function make no difference.

`0001_accounts.sql` works on a new and on an existing database:

- **None of the four tables:** it creates everything.
- **All four tables:** it keeps the tables, their rows, policies and triggers, and compares them with the definition. It sets the grants and adds the two last functions of the table above.
- **One to three of them:** it stops.

When something differs, it stops with a list of what it expected and what it found. The whole file is then undone, so it must run in one transaction. The Supabase CLI does that. With `psql`, use `psql --single-transaction -v ON_ERROR_STOP=1 -f <file>`. If the database has rights to write for `authenticated`, the file takes them away.

### Who may do what

| Role | The four tables | `is_tenant_member`, `is_workspace_member` | `ensure_personal_workspace`, `accounts_schema_differences` |
|---|---|---|---|
| `anon` | nothing | no | no |
| `authenticated` | read, only where the person is a member | execute | no |
| `service_role` | read and write | execute | execute |

A policy of yours that calls `is_tenant_member` or `is_workspace_member` needs `to authenticated`. Without it, the policy also applies to `anon`, and each query of `anon` on that table fails, because `anon` may not execute the function:

```sql
create policy "Workspace members read notes" on public.notes
  for select to authenticated using (public.is_workspace_member(workspace_id));
```

A signed-in person never writes these tables directly. Write them on the server, or in a `security definer` function of the app that checks who calls it.

### What an app may add

- Columns that allow null or have a default, with checks and foreign keys of their own.
- Foreign keys of your own columns together with columns of the package, for example `(default_team_id, id)` to a table with `(id, workspace_id)`. It allows only a team of the same workspace.
- Indexes that are not unique, and unique rules with the primary key as a part of their key. After `include` it does not count.
- Triggers, and tables of its own that point to the four tables.

Not allowed are another policy on the four tables, a unique rule or a check on a column of the package, also in an expression or a condition, a foreign key with only columns of the package or with one of them and `match full`, and a required column without a default. The package could then not add a row, or would no longer decide who reads.

Rules on your own columns can stop new accounts too, and the package does not find them. For example, a unique column with a fixed default, or with a value generated from the name, accepts only the first new person. So create two new persons in the database tests of your app, and call `ensure_personal_workspace` for each of them. Both calls must return `is_new` as true.

## Create a personal workspace

`ensure_personal_workspace` returns one row with `workspace_id`, `tenant_id` and `is_new`. It returns the oldest workspace in which the person is a member, also as a guest of somebody else. Without one, it creates an organization "Personal" and a workspace "Workspace", and `is_new` is true.

It takes the id of any person, so only the server may call it. For a log-in in the browser, write a wrapper that uses the signed-in person:

```sql
create function public.ensure_personal_access() returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_access record;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  select * into v_access from public.ensure_personal_workspace(auth.uid());
  if v_access.is_new then
    -- The setup of your app for v_access.workspace_id. An error here undoes the workspace too.
  end if;
  return v_access.workspace_id;
end;
$$;

revoke all on function public.ensure_personal_access() from public, anon;
grant execute on function public.ensure_personal_access() to authenticated, service_role;
```

- **Several log-ins at the same time** create one workspace. The function holds `pg_advisory_xact_lock(hashtext(user_id::text))` until the end of the transaction, so the setup of the wrapper runs once too.
- A function that deletes an account takes the same lock first.
- Call it with the default isolation level, `read committed`. With `repeatable read`, a second call at the same time would not see the new workspace.

## Find differences

A later migration of the app can change an object of the package by accident. Call this in the database tests of the app, as `service_role` or as the owner of the function:

```sql
select * from public.accounts_schema_differences();
```

No row means no difference. Otherwise each row has `item`, `expected` and `actual`. `actual` is null when something is missing. `expected` is null when something is there that the package does not allow.

```ts
it("keeps the account tables as released", async () => {
  const { data, error } = await serviceRoleClient.rpc("accounts_schema_differences");
  expect(error).toBeNull();
  expect(data).toEqual([]);
});
```
