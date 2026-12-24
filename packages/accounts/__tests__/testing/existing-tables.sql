-- The account tables as an app could have written them before this package.
-- The same tables, helper functions, policies and triggers as the released file creates, with three things of the app:
-- its own update_updated_at_column, a column of its own, and rights to write for authenticated.

CREATE FUNCTION public.update_updated_at_column() RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.tenant_members (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null,
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id),
  constraint tenant_members_role_check check (role in ('owner', 'admin', 'member'))
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id),
  constraint workspace_members_role_check check (role in ('admin', 'member', 'guest'))
);

create index tenant_members_user_id_idx on public.tenant_members (user_id);
create index workspace_members_user_id_idx on public.workspace_members (user_id);

create trigger set_tenants_updated_at before update on public.tenants
  for each row execute function public.update_updated_at_column();
create trigger set_workspaces_updated_at before update on public.workspaces
  for each row execute function public.update_updated_at_column();

-- Security definer, so the lookup does not go through the policies that call it.
create function public.is_tenant_member(check_tenant_id uuid) returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.tenant_members
    where tenant_id = check_tenant_id
      and user_id = auth.uid()
  );
$$;

create function public.is_workspace_member(check_workspace_id uuid) returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_members
    where workspace_id = check_workspace_id
      and user_id = auth.uid()
  );
$$;

alter table public.tenants enable row level security;
alter table public.tenant_members enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;

-- Reading only. No policy allows a write.
create policy "Tenant members read tenants" on public.tenants
  for select to authenticated using (public.is_tenant_member(id));
create policy "Tenant members read tenant members" on public.tenant_members
  for select to authenticated using (public.is_tenant_member(tenant_id));
create policy "Workspace members read workspaces" on public.workspaces
  for select to authenticated using (public.is_workspace_member(id));
create policy "Workspace members read workspace members" on public.workspace_members
  for select to authenticated using (public.is_workspace_member(workspace_id));

alter table public.workspaces add column color text not null default 'blue';
alter table public.workspaces add constraint workspaces_color_check check (color in ('blue', 'green'));

grant select, insert, update, delete
  on public.tenants, public.tenant_members, public.workspaces, public.workspace_members to authenticated, service_role;
