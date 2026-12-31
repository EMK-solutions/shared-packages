-- @emk/billing 0002_payments.sql
-- Released SQL: do not edit it. `emk-billing check` compares this copy with the package.
--
-- The customer of an organization at a payment service, and the state of its subscription. Knows no payment service, no
-- price and no plan: the app gives the ids and the keys. The credits of a paid invoice go through grant_credits, with the
-- id of the invoice in the key, so an invoice counts once.
-- Needs 0001_billing.sql. The file changes no table that exists. It replaces billing_schema_differences, which now also
-- compares what is new here. It must run in one transaction, as the Supabase CLI does.

select set_config('emk_billing.transaction', 'open', true);

do $start$
begin
  if coalesce(current_setting('emk_billing.transaction', true), '') <> 'open' then
    raise exception 'Run this file in one transaction.';
  end if;
  if to_regclass('public.credit_grants') is null
    or to_regprocedure('public.billing_schema_differences()') is null then
    raise exception 'The billing tables are missing. Run 0001_billing.sql of @emk/billing first.';
  end if;
end;
$start$;

-- One row for each organization that ever started a payment. The payment service holds the history and the invoices.
create table public.billing_customers (
  tenant_id uuid primary key references public.tenants (id) on delete cascade,
  customer_id text not null,
  subscription_id text,
  plan_key text,
  status text,
  is_active boolean not null default false,
  period_ends_at timestamptz,
  ends_at timestamptz,
  last_sync bigint not null default 0,
  applied_sync bigint not null default 0,
  created_at timestamptz not null default now(),
  constraint billing_customers_customer_id_key unique (customer_id),
  constraint billing_customers_subscription_check check (
    (subscription_id is null) = (status is null) and (subscription_id is null) = (plan_key is null)
    and (subscription_id is not null or not is_active)
  ),
  constraint billing_customers_sync_check check (applied_sync between 0 and last_sync)
);
comment on column public.billing_customers.is_active is 'The organization has its plan now. Says nothing about credits: only a paid invoice gives them.';
comment on column public.billing_customers.ends_at is 'The end of a subscription that is cancelled already. Null: it renews.';
comment on column public.billing_customers.last_sync is 'The number of the last run that started to read the payment service.';
comment on column public.billing_customers.applied_sync is 'The number of the run that wrote this state. A run with a lower number changes nothing.';

-- No policy: a member reads through subscription_summary, the server writes through the functions.
alter table public.billing_customers enable row level security;
revoke all on public.billing_customers from public, anon, authenticated, service_role;
grant select on public.billing_customers to service_role;

create function public.find_billing_customer(p_tenant_id uuid) returns text
language sql
stable
security definer
set search_path = ''
as $body$
  select c.customer_id from public.billing_customers c where c.tenant_id = p_tenant_id;
$body$;

create function public.save_billing_customer(p_tenant_id uuid, p_customer_id text) returns text
language plpgsql
security definer
set search_path = ''
as $body$
begin
  -- The organization before its rows, as the deletion of an account does.
  perform 1 from public.tenants t where t.id = p_tenant_id for key share;
  if not found then
    raise exception 'There is no organization with this id.' using errcode = 'foreign_key_violation';
  end if;
  insert into public.billing_customers (tenant_id, customer_id) values (p_tenant_id, p_customer_id)
  on conflict (tenant_id) do nothing;
  return (select c.customer_id from public.billing_customers c where c.tenant_id = p_tenant_id);
end;
$body$;

-- For a customer that is gone at the payment service. The state goes with it. The credits stay: they are paid.
create function public.replace_billing_customer(p_tenant_id uuid, p_gone_customer_id text, p_customer_id text) returns text
language plpgsql
security definer
set search_path = ''
as $body$
begin
  perform 1 from public.tenants t where t.id = p_tenant_id for key share;
  if not found then
    raise exception 'There is no organization with this id.' using errcode = 'foreign_key_violation';
  end if;
  update public.billing_customers c
  set customer_id = p_customer_id, subscription_id = null, plan_key = null, status = null, is_active = false,
    period_ends_at = null, ends_at = null, last_sync = 0, applied_sync = 0
  where c.tenant_id = p_tenant_id and c.customer_id = p_gone_customer_id;
  return (select c.customer_id from public.billing_customers c where c.tenant_id = p_tenant_id);
end;
$body$;

create function public.start_subscription_sync(p_customer_id text) returns table (tenant_id uuid, sync bigint)
language sql
security definer
set search_path = ''
as $body$
  update public.billing_customers c set last_sync = c.last_sync + 1
  where c.customer_id = p_customer_id
  returning c.tenant_id, c.last_sync;
$body$;

create function public.apply_subscription(
  p_customer_id text, p_sync bigint, p_subscription_id text, p_plan_key text, p_status text, p_is_active boolean,
  p_period_ends_at timestamptz, p_ends_at timestamptz
) returns text
language plpgsql
security definer
set search_path = ''
as $body$
declare
  v_applied_sync bigint;
begin
  select c.applied_sync into v_applied_sync
  from public.billing_customers c where c.customer_id = p_customer_id for update;
  if not found then
    return 'unknown_customer';
  end if;
  if p_sync is null or p_sync < 1 then
    raise exception 'The number of the run is missing.' using errcode = 'invalid_parameter_value';
  end if;
  if p_sync <= v_applied_sync then
    return 'outdated';
  end if;
  update public.billing_customers c
  set subscription_id = p_subscription_id, plan_key = p_plan_key, status = p_status, is_active = p_is_active,
    period_ends_at = p_period_ends_at, ends_at = p_ends_at, applied_sync = p_sync
  where c.customer_id = p_customer_id;
  return 'applied';
end;
$body$;

create function public.billing_customers_after(p_customer_id text, p_limit integer) returns setof text
language sql
stable
security definer
set search_path = ''
as $body$
  select c.customer_id from public.billing_customers c
  where c.customer_id > coalesce(p_customer_id, '')
  order by c.customer_id
  limit least(greatest(p_limit, 0), 1000);
$body$;

create function public.subscription_summary(p_tenant_id uuid)
returns table (plan_key text, status text, is_active boolean, period_ends_at timestamptz, ends_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $body$
  select c.plan_key, c.status, c.is_active, c.period_ends_at, c.ends_at
  from public.billing_customers c
  where c.tenant_id = p_tenant_id and c.subscription_id is not null and public.is_tenant_member(p_tenant_id);
$body$;

create function public.withdraw_credits(p_tenant_id uuid, p_grant_key text) returns boolean
language plpgsql
security definer
set search_path = ''
as $body$
begin
  perform public.lock_billing_account(p_tenant_id, null);
  -- The row stays, so that the same key cannot give the credits again.
  update public.credit_grants c set expires_at = now()
  where c.tenant_id = p_tenant_id and c.grant_key = p_grant_key and (c.expires_at is null or c.expires_at > now());
  return found;
end;
$body$;

create or replace function public.billing_schema_differences()
returns table (item text, expected text, actual text)
language sql
stable
set search_path = ''
as $body$
  with billing_tables (name, id) as (
    select name, to_regclass('public.' || name)
    from unnest(array['billing_defaults', 'billing_accounts', 'credit_grants', 'usage_reservations', 'usage_ledger',
      'billing_customers']) name
  ),
  billing_functions (name, id) as (
    select name, to_regprocedure('public.' || name)
    from unnest(array[
      'billing_month(timestamptz)', 'billing_balance(uuid)', 'lock_billing_account(uuid,uuid)',
      'book_usage(uuid,text,uuid,uuid,text,bigint,bigint,jsonb,timestamptz)', 'require_tenant_workspace(uuid,uuid)',
      'require_billing_amounts(bigint,bigint)',
      'set_billing_defaults(bigint,text)', 'set_billing_account(uuid,bigint,text)',
      'grant_credits(uuid,text,bigint,timestamptz,text)', 'reserve_usage(uuid,text,uuid,uuid,text,bigint,integer)',
      'settle_usage(uuid,text,bigint,bigint,jsonb)', 'release_usage(uuid,text)',
      'record_usage(uuid,text,uuid,uuid,text,bigint,bigint,jsonb)', 'usage_summary(uuid)',
      'find_billing_customer(uuid)', 'save_billing_customer(uuid,text)', 'replace_billing_customer(uuid,text,text)',
      'start_subscription_sync(text)',
      'apply_subscription(text,bigint,text,text,text,boolean,timestamptz,timestamptz)',
      'billing_customers_after(text,integer)', 'subscription_summary(uuid)', 'withdraw_credits(uuid,text)'
    ]) name
  ),
  expected (item, definition) as (
    values
      ('column billing_defaults.is_only_row', 'boolean not null default true'),
      ('column billing_defaults.monthly_credits', 'bigint not null'),
      ('column billing_defaults.on_limit', 'text not null'),
      ('column billing_accounts.tenant_id', 'uuid not null'),
      ('column billing_accounts.monthly_credits', 'bigint'),
      ('column billing_accounts.on_limit', 'text'),
      ('column credit_grants.id', 'uuid not null default gen_random_uuid()'),
      ('column credit_grants.tenant_id', 'uuid not null'),
      ('column credit_grants.grant_key', 'text not null'),
      ('column credit_grants.credits', 'bigint not null'),
      ('column credit_grants.credits_used', 'bigint not null default 0'),
      ('column credit_grants.expires_at', 'timestamp with time zone'),
      ('column credit_grants.reason', 'text not null'),
      ('column credit_grants.created_at', 'timestamp with time zone not null default now()'),
      ('column usage_reservations.tenant_id', 'uuid not null'),
      ('column usage_reservations.operation_key', 'text not null'),
      ('column usage_reservations.workspace_id', 'uuid'),
      ('column usage_reservations.user_id', 'uuid'),
      ('column usage_reservations.feature', 'text not null'),
      ('column usage_reservations.credits', 'bigint not null'),
      ('column usage_reservations.created_at', 'timestamp with time zone not null default now()'),
      ('column usage_reservations.expires_at', 'timestamp with time zone not null'),
      ('column usage_ledger.tenant_id', 'uuid not null'),
      ('column usage_ledger.operation_key', 'text not null'),
      ('column usage_ledger.workspace_id', 'uuid'),
      ('column usage_ledger.user_id', 'uuid'),
      ('column usage_ledger.feature', 'text not null'),
      ('column usage_ledger.month', 'date not null'),
      ('column usage_ledger.credits', 'bigint not null'),
      ('column usage_ledger.prepaid_credits', 'bigint not null'),
      ('column usage_ledger.cost_micros', 'bigint'),
      ('column usage_ledger.details', 'jsonb not null default ''{}''::jsonb'),
      ('column usage_ledger.created_at', 'timestamp with time zone not null default now()'),
      ('column billing_customers.tenant_id', 'uuid not null'),
      ('column billing_customers.customer_id', 'text not null'),
      ('column billing_customers.subscription_id', 'text'),
      ('column billing_customers.plan_key', 'text'),
      ('column billing_customers.status', 'text'),
      ('column billing_customers.is_active', 'boolean not null default false'),
      ('column billing_customers.period_ends_at', 'timestamp with time zone'),
      ('column billing_customers.ends_at', 'timestamp with time zone'),
      ('column billing_customers.last_sync', 'bigint not null default 0'),
      ('column billing_customers.applied_sync', 'bigint not null default 0'),
      ('column billing_customers.created_at', 'timestamp with time zone not null default now()'),
      ('constraint billing_customers_pkey on billing_customers', 'PRIMARY KEY (tenant_id)'),
      ('constraint billing_customers_customer_id_key on billing_customers', 'UNIQUE (customer_id)'),
      ('constraint billing_customers_tenant_id_fkey on billing_customers', 'FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE'),
      ('constraint billing_customers_subscription_check on billing_customers', 'CHECK ((((subscription_id IS NULL) = (status IS NULL)) AND ((subscription_id IS NULL) = (plan_key IS NULL)) AND ((subscription_id IS NOT NULL) OR (NOT is_active))))'),
      ('constraint billing_customers_sync_check on billing_customers', 'CHECK (((applied_sync >= 0) AND (applied_sync <= last_sync)))'),
      ('table billing_customers', 'logged'),
      ('row security of billing_customers', 'on'),
      ('grants of billing_customers to anon', 'none'),
      ('grants of billing_customers to authenticated', 'none'),
      ('grants of billing_customers to service_role', 'SELECT'),
      ('function find_billing_customer(uuid)', '(p_tenant_id uuid) text sql stable security definer search_path="": md5 9e815c91ce28fcd0b177789a431d0310'),
      ('function save_billing_customer(uuid,text)', '(p_tenant_id uuid, p_customer_id text) text plpgsql volatile security definer search_path="": md5 aaf6f662cc37e8d2e4bde5e1ff381890'),
      ('function replace_billing_customer(uuid,text,text)', '(p_tenant_id uuid, p_gone_customer_id text, p_customer_id text) text plpgsql volatile security definer search_path="": md5 97a09e7c200ea180877f9370812e69a1'),
      ('function start_subscription_sync(text)', '(p_customer_id text) TABLE(tenant_id uuid, sync bigint) sql volatile security definer search_path="": md5 cf43444ff7b621bbdbcefb56a0511e07'),
      ('function apply_subscription(text,bigint,text,text,text,boolean,timestamptz,timestamptz)', '(p_customer_id text, p_sync bigint, p_subscription_id text, p_plan_key text, p_status text, p_is_active boolean, p_period_ends_at timestamp with time zone, p_ends_at timestamp with time zone) text plpgsql volatile security definer search_path="": md5 fe347f7f51bc02373a9e081eef37cf65'),
      ('function billing_customers_after(text,integer)', '(p_customer_id text, p_limit integer) SETOF text sql stable security definer search_path="": md5 905f667f171a4cc57977d1f55159f091'),
      ('function subscription_summary(uuid)', '(p_tenant_id uuid) TABLE(plan_key text, status text, is_active boolean, period_ends_at timestamp with time zone, ends_at timestamp with time zone) sql stable security definer search_path="": md5 b97044a05e5d55519c37929d1bf3f7c0'),
      ('function withdraw_credits(uuid,text)', '(p_tenant_id uuid, p_grant_key text) boolean plpgsql volatile security definer search_path="": md5 296564fbec3d61f5a0c46aeefd963006'),
      ('execute of find_billing_customer(uuid)', 'service_role'),
      ('execute of save_billing_customer(uuid,text)', 'service_role'),
      ('execute of replace_billing_customer(uuid,text,text)', 'service_role'),
      ('execute of start_subscription_sync(text)', 'service_role'),
      ('execute of apply_subscription(text,bigint,text,text,text,boolean,timestamptz,timestamptz)', 'service_role'),
      ('execute of billing_customers_after(text,integer)', 'service_role'),
      ('execute of subscription_summary(uuid)', 'authenticated'),
      ('execute of withdraw_credits(uuid,text)', 'service_role'),
      ('constraint billing_defaults_is_only_row_check on billing_defaults', 'CHECK (is_only_row)'),
      ('constraint billing_defaults_monthly_credits_check on billing_defaults', 'CHECK (((monthly_credits >= 0) AND (monthly_credits <= ''1000000000000''::bigint)))'),
      ('constraint billing_defaults_on_limit_check on billing_defaults', 'CHECK ((on_limit = ANY (ARRAY[''stop''::text, ''warn''::text])))'),
      ('constraint billing_defaults_pkey on billing_defaults', 'PRIMARY KEY (is_only_row)'),
      ('constraint billing_accounts_monthly_credits_check on billing_accounts', 'CHECK (((monthly_credits >= 0) AND (monthly_credits <= ''1000000000000''::bigint)))'),
      ('constraint billing_accounts_on_limit_check on billing_accounts', 'CHECK ((on_limit = ANY (ARRAY[''stop''::text, ''warn''::text])))'),
      ('constraint billing_accounts_pkey on billing_accounts', 'PRIMARY KEY (tenant_id)'),
      ('constraint billing_accounts_tenant_id_fkey on billing_accounts', 'FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE'),
      ('constraint credit_grants_credits_check on credit_grants', 'CHECK (((credits >= 1) AND (credits <= ''1000000000000''::bigint)))'),
      ('constraint credit_grants_credits_used_check on credit_grants', 'CHECK (((credits_used >= 0) AND (credits_used <= credits)))'),
      ('constraint credit_grants_pkey on credit_grants', 'PRIMARY KEY (id)'),
      ('constraint credit_grants_tenant_id_grant_key_key on credit_grants', 'UNIQUE (tenant_id, grant_key)'),
      ('constraint credit_grants_tenant_id_fkey on credit_grants', 'FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE'),
      ('constraint usage_reservations_credits_check on usage_reservations', 'CHECK (((credits >= 1) AND (credits <= ''1000000000000''::bigint)))'),
      ('constraint usage_reservations_pkey on usage_reservations', 'PRIMARY KEY (tenant_id, operation_key)'),
      ('constraint usage_reservations_tenant_id_fkey on usage_reservations', 'FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE'),
      ('constraint usage_reservations_workspace_id_fkey on usage_reservations', 'FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE SET NULL'),
      ('constraint usage_reservations_user_id_fkey on usage_reservations', 'FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL'),
      ('constraint usage_ledger_credits_check on usage_ledger', 'CHECK (((credits >= 0) AND (credits <= ''1000000000000''::bigint)))'),
      ('constraint usage_ledger_prepaid_credits_check on usage_ledger', 'CHECK (((prepaid_credits >= 0) AND (prepaid_credits <= credits)))'),
      ('constraint usage_ledger_cost_micros_check on usage_ledger', 'CHECK (((cost_micros >= 0) AND (cost_micros <= ''1000000000000''::bigint)))'),
      ('constraint usage_ledger_month_check on usage_ledger', 'CHECK ((EXTRACT(day FROM month) = (1)::numeric))'),
      ('constraint usage_ledger_pkey on usage_ledger', 'PRIMARY KEY (tenant_id, operation_key)'),
      ('constraint usage_ledger_tenant_id_fkey on usage_ledger', 'FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE'),
      ('constraint usage_ledger_workspace_id_fkey on usage_ledger', 'FOREIGN KEY (workspace_id) REFERENCES public.workspaces(id) ON DELETE SET NULL'),
      ('constraint usage_ledger_user_id_fkey on usage_ledger', 'FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL'),
      ('index usage_ledger_workspace_id_idx on usage_ledger', 'CREATE INDEX usage_ledger_workspace_id_idx ON public.usage_ledger USING btree (workspace_id)'),
      ('index usage_reservations_user_id_idx on usage_reservations', 'CREATE INDEX usage_reservations_user_id_idx ON public.usage_reservations USING btree (user_id)'),
      ('index usage_reservations_workspace_id_idx on usage_reservations', 'CREATE INDEX usage_reservations_workspace_id_idx ON public.usage_reservations USING btree (workspace_id)'),
      ('index usage_ledger_user_id_idx on usage_ledger', 'CREATE INDEX usage_ledger_user_id_idx ON public.usage_ledger USING btree (user_id)'),
      ('index usage_ledger_tenant_id_month_idx on usage_ledger', 'CREATE INDEX usage_ledger_tenant_id_month_idx ON public.usage_ledger USING btree (tenant_id, month)'),
      ('table billing_defaults', 'logged'),
      ('table billing_accounts', 'logged'),
      ('table credit_grants', 'logged'),
      ('table usage_reservations', 'logged'),
      ('table usage_ledger', 'logged'),
      ('row security of billing_defaults', 'on'),
      ('row security of billing_accounts', 'on'),
      ('row security of credit_grants', 'on'),
      ('row security of usage_reservations', 'on'),
      ('row security of usage_ledger', 'on'),
      ('function billing_month(timestamptz)', '(p_time timestamp with time zone) date sql immutable search_path="": md5 61851478f69be291d951e21405a8969b'),
      ('function billing_balance(uuid)', '(p_tenant_id uuid) TABLE(on_limit text, monthly_credits bigint, used_credits bigint, used_prepaid_credits bigint, reserved_credits bigint, prepaid_credits_left bigint, credits_left bigint) sql stable search_path="": md5 65986ada9aa821fef5c17fda7d02343d'),
      ('function lock_billing_account(uuid,uuid)', '(p_tenant_id uuid, p_user_id uuid) void plpgsql volatile search_path="": md5 778a36ecee40690b13cd96378343cccc'),
      ('function book_usage(uuid,text,uuid,uuid,text,bigint,bigint,jsonb,timestamptz)', '(p_tenant_id uuid, p_operation_key text, p_workspace_id uuid, p_user_id uuid, p_feature text, p_credits bigint, p_cost_micros bigint, p_details jsonb, p_time timestamp with time zone) void plpgsql volatile search_path="": md5 96fe40bbdf902826f42b7381f0fd285f'),
      ('function require_tenant_workspace(uuid,uuid)', '(p_tenant_id uuid, p_workspace_id uuid) void plpgsql volatile search_path="": md5 dc0fd8a1b865820fa21cfe9f6758b52b'),
      ('function require_billing_amounts(bigint,bigint)', '(p_credits bigint, p_cost_micros bigint) void plpgsql volatile search_path="": md5 523cba2ea7b9399d4d827bad51ffa798'),
      ('function set_billing_defaults(bigint,text)', '(p_monthly_credits bigint, p_on_limit text) void sql volatile security definer search_path="": md5 474a988800313a94eacab0403faf2eb9'),
      ('function set_billing_account(uuid,bigint,text)', '(p_tenant_id uuid, p_monthly_credits bigint, p_on_limit text) void plpgsql volatile security definer search_path="": md5 41b9bf00408be46564c6547ecf358f02'),
      ('function grant_credits(uuid,text,bigint,timestamptz,text)', '(p_tenant_id uuid, p_grant_key text, p_credits bigint, p_expires_at timestamp with time zone, p_reason text) boolean plpgsql volatile security definer search_path="": md5 7935f4178a264edc1c6e17456bd0bd19'),
      ('function reserve_usage(uuid,text,uuid,uuid,text,bigint,integer)', '(p_tenant_id uuid, p_operation_key text, p_workspace_id uuid, p_user_id uuid, p_feature text, p_credits bigint, p_valid_seconds integer) TABLE(is_reserved boolean, credits_left bigint) plpgsql volatile security definer search_path="": md5 649ec82da1eaeb0e6fbe85d283497ab2'),
      ('function settle_usage(uuid,text,bigint,bigint,jsonb)', '(p_tenant_id uuid, p_operation_key text, p_credits bigint, p_cost_micros bigint, p_details jsonb) bigint plpgsql volatile security definer search_path="": md5 cb769d89c467712029aa83ec194eac3c'),
      ('function release_usage(uuid,text)', '(p_tenant_id uuid, p_operation_key text) void plpgsql volatile security definer search_path="": md5 4acf3e038234542b4327ad052a14b173'),
      ('function record_usage(uuid,text,uuid,uuid,text,bigint,bigint,jsonb)', '(p_tenant_id uuid, p_operation_key text, p_workspace_id uuid, p_user_id uuid, p_feature text, p_credits bigint, p_cost_micros bigint, p_details jsonb) bigint plpgsql volatile security definer search_path="": md5 824c5f065cc4eb398307fecf0ab1578f'),
      ('function usage_summary(uuid)', '(p_tenant_id uuid) TABLE(on_limit text, monthly_credits bigint, used_credits bigint, used_prepaid_credits bigint, reserved_credits bigint, prepaid_credits_left bigint, credits_left bigint, resets_at timestamp with time zone, prepaid_expires_at timestamp with time zone) sql stable security definer search_path="": md5 44ac950e7a0205c7d7bdaf9f5e4b515b'),
      ('execute of billing_month(timestamptz)', 'none'),
      ('execute of billing_balance(uuid)', 'none'),
      ('execute of lock_billing_account(uuid,uuid)', 'none'),
      ('execute of book_usage(uuid,text,uuid,uuid,text,bigint,bigint,jsonb,timestamptz)', 'none'),
      ('execute of require_tenant_workspace(uuid,uuid)', 'none'),
      ('execute of require_billing_amounts(bigint,bigint)', 'none'),
      ('execute of set_billing_defaults(bigint,text)', 'service_role'),
      ('execute of set_billing_account(uuid,bigint,text)', 'service_role'),
      ('execute of grant_credits(uuid,text,bigint,timestamptz,text)', 'service_role'),
      ('execute of reserve_usage(uuid,text,uuid,uuid,text,bigint,integer)', 'service_role'),
      ('execute of settle_usage(uuid,text,bigint,bigint,jsonb)', 'service_role'),
      ('execute of release_usage(uuid,text)', 'service_role'),
      ('execute of record_usage(uuid,text,uuid,uuid,text,bigint,bigint,jsonb)', 'service_role'),
      ('execute of usage_summary(uuid)', 'authenticated'),
      ('execute of billing_schema_differences()', 'service_role'),
      ('owner of the tables and functions', 'the same role'),
      ('grants of billing_defaults to anon', 'none'),
      ('grants of billing_accounts to anon', 'none'),
      ('grants of credit_grants to anon', 'none'),
      ('grants of usage_reservations to anon', 'none'),
      ('grants of usage_ledger to anon', 'none'),
      ('grants of billing_defaults to authenticated', 'none'),
      ('grants of billing_accounts to authenticated', 'none'),
      ('grants of credit_grants to authenticated', 'none'),
      ('grants of usage_reservations to authenticated', 'none'),
      ('grants of usage_ledger to authenticated', 'none'),
      ('grants of billing_defaults to service_role', 'SELECT'),
      ('grants of billing_accounts to service_role', 'SELECT'),
      ('grants of credit_grants to service_role', 'SELECT'),
      ('grants of usage_reservations to service_role', 'SELECT'),
      ('grants of usage_ledger to service_role', 'SELECT')
  ),
  found (item, definition) as (
    select format('column %s.%s', t.name, a.attname),
      format_type(a.atttypid, a.atttypmod) || case when a.attnotnull then ' not null' else '' end
        || coalesce(' default ' || pg_get_expr(d.adbin, d.adrelid), '')
    from billing_tables t
    join pg_catalog.pg_attribute a on a.attrelid = t.id and a.attnum > 0 and not a.attisdropped
    left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    union all
    select format('constraint %s on %s', k.conname, t.name),
      pg_get_constraintdef(k.oid) || case when k.convalidated then '' else ' (not validated)' end
        -- A foreign key works through triggers on both tables.
        || case when exists (select 1 from pg_catalog.pg_trigger g where g.tgconstraint = k.oid and g.tgenabled in ('D', 'R'))
          then ' (disabled)' else '' end
    from billing_tables t
    join pg_catalog.pg_constraint k on k.conrelid = t.id and k.contype in ('p', 'u', 'f', 'c', 'x')
    union all
    -- An index of the product is allowed when it is not unique, because it refuses no row.
    select i.item, pg_get_indexdef(i.id) || case when i.is_valid then '' else ' (invalid)' end
    from (
      select format('index %s on %s', c.relname, t.name) as item, x.indexrelid as id, x.indisunique as is_unique,
        x.indisvalid as is_valid
      from billing_tables t
      join pg_catalog.pg_index x on x.indrelid = t.id
      join pg_catalog.pg_class c on c.oid = x.indexrelid
      where not exists (select 1 from pg_catalog.pg_constraint k where k.conindid = x.indexrelid and k.conrelid = t.id)
    ) i
    where i.is_unique or i.item in (select e.item from expected e)
    union all
    select format('trigger %s on %s', g.tgname, t.name), pg_get_triggerdef(g.oid)
    from billing_tables t
    join pg_catalog.pg_trigger g on g.tgrelid = t.id and not g.tgisinternal
    union all
    -- A rule can turn an insert into nothing, without an error.
    select format('rule %s on %s', w.rulename, t.name), pg_get_ruledef(w.oid)
    from billing_tables t
    join pg_catalog.pg_rewrite w on w.ev_class = t.id
    union all
    select format('table %s', t.name), case c.relpersistence when 'p' then 'logged' else 'unlogged' end
    from billing_tables t
    join pg_catalog.pg_class c on c.oid = t.id
    union all
    -- A query of a table also reads the rows of the tables that inherit from it.
    select format('table %s inherits from %s', h.inhrelid::regclass, t.name), 'yes'
    from billing_tables t
    join pg_catalog.pg_inherits h on h.inhparent = t.id
    union all
    select format('row security of %s', t.name),
      case when c.relrowsecurity then 'on' else 'off' end || case when c.relforcerowsecurity then ' (forced)' else '' end
    from billing_tables t
    join pg_catalog.pg_class c on c.oid = t.id
    union all
    select format('policy %I on %s', p.policyname, t.name), lower(p.permissive) || ' for ' || lower(p.cmd)
    from billing_tables t
    join pg_catalog.pg_policies p on p.schemaname = 'public' and p.tablename = t.name
    union all
    select format('function %s', f.name),
      '(' || pg_get_function_arguments(p.oid) || ') ' || pg_get_function_result(p.oid) || ' ' || l.lanname
        || case p.provolatile when 's' then ' stable' when 'i' then ' immutable' else ' volatile' end
        || case when p.proisstrict then ' strict' else '' end
        || case when p.prosecdef then ' security definer' else '' end
        || coalesce(' ' || array_to_string(p.proconfig, ' '), '')
        || ': md5 ' || md5(btrim(regexp_replace(p.prosrc, '\s+', ' ', 'g')))
    from billing_functions f
    join pg_catalog.pg_proc p on p.oid = f.id
    join pg_catalog.pg_language l on l.oid = p.prolang
    union all
    -- The API and a call with fewer parameters could choose a second function with the same name.
    select format('function %s(%s)', p.proname, replace(oidvectortypes(p.proargtypes), ', ', ',')),
      '(' || pg_get_function_arguments(p.oid) || ')'
    from pg_catalog.pg_proc p
    where p.pronamespace = to_regnamespace('public')
      and p.proname in (select split_part(f.name, '(', 1) from billing_functions f union all select 'billing_schema_differences')
      and p.oid not in (select f.id from billing_functions f where f.id is not null)
      and p.oid <> to_regprocedure('public.billing_schema_differences()')
    union all
    -- One role runs the whole file, so one role owns everything. Which one does not matter.
    select 'owner of the tables and functions',
      case when count(distinct o.owner) = 1 then 'the same role'
        else string_agg(distinct pg_get_userbyid(o.owner)::text, ', ') end
    from (
      select c.relowner as owner from billing_tables t join pg_catalog.pg_class c on c.oid = t.id
      union all
      select p.proowner from billing_functions f join pg_catalog.pg_proc p on p.oid = f.id
      union all
      select p.proowner from pg_catalog.pg_proc p where p.oid = to_regprocedure('public.billing_schema_differences()')
    ) o
    union all
    select format('execute of %s', f.name),
      coalesce((
        select string_agg(r, ', ' order by r) from unnest(array['anon', 'authenticated', 'service_role']) r
        where has_function_privilege(r, f.id, 'EXECUTE')
      ), 'none')
    from (
      select name, id from billing_functions
      union all
      select 'billing_schema_differences()', to_regprocedure('public.billing_schema_differences()')
    ) f
    where f.id is not null
    union all
    select format('grants of %s to %s', t.name, r.name),
      coalesce((
        select string_agg(g.privilege, ', ' order by g.position)
        from unnest(array['SELECT', 'INSERT', 'UPDATE', 'REFERENCES', 'DELETE', 'TRUNCATE', 'TRIGGER']
            -- Postgres 16 and older do not know this right and would stop.
            || case when current_setting('server_version_num')::integer >= 170000 then array['MAINTAIN'] else '{}' end)
          with ordinality g (privilege, position)
        where case when g.privilege in ('DELETE', 'TRUNCATE', 'TRIGGER', 'MAINTAIN')
          then has_table_privilege(r.name, t.id, g.privilege)
          else has_any_column_privilege(r.name, t.id, g.privilege)
        end
      ), 'none')
    from billing_tables t
    cross join unnest(array['anon', 'authenticated', 'service_role']) r (name)
    where t.id is not null
  )
  select coalesce(e.item, f.item), e.definition, f.definition
  from expected e
  full join found f on f.item = e.item
  where e.definition is distinct from f.definition
  order by 1;
$body$;

revoke all on function public.find_billing_customer(uuid), public.save_billing_customer(uuid, text),
  public.replace_billing_customer(uuid, text, text), public.start_subscription_sync(text),
  public.apply_subscription(text, bigint, text, text, text, boolean, timestamptz, timestamptz),
  public.billing_customers_after(text, integer), public.subscription_summary(uuid), public.withdraw_credits(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.find_billing_customer(uuid), public.save_billing_customer(uuid, text),
  public.replace_billing_customer(uuid, text, text), public.start_subscription_sync(text),
  public.apply_subscription(text, bigint, text, text, text, boolean, timestamptz, timestamptz),
  public.billing_customers_after(text, integer), public.withdraw_credits(uuid, text)
  to service_role;
grant execute on function public.subscription_summary(uuid) to authenticated;

comment on function public.find_billing_customer(uuid) is
  'The id of the organization at the payment service, or null.';
comment on function public.save_billing_customer(uuid, text) is
  'Stores the id of the organization at the payment service, when it has none. Returns the stored id, which can be that of another call.';
comment on function public.replace_billing_customer(uuid, text, text) is
  'Stores a new id in place of one that is gone at the payment service, and forgets the state of the old one. Returns the stored id.';
comment on function public.start_subscription_sync(text) is
  'Call it before each read of the payment service. Returns the organization and the number for apply_subscription. No row for an unknown customer.';
comment on function public.apply_subscription(text, bigint, text, text, text, boolean, timestamptz, timestamptz) is
  'Stores what the payment service said. applied, outdated (a later run wrote already) or unknown_customer. Without a subscription, the id, the plan and the status are null.';
comment on function public.billing_customers_after(text, integer) is
  'The next customers by id, at most 1000, for a run over all of them. Start with null.';
comment on function public.subscription_summary(uuid) is
  'The plan of an organization for its members. No row for everybody else, and none without a subscription.';
comment on function public.withdraw_credits(uuid, text) is
  'Ends the unused rest of prepaid credits now, for example after a refund. What was used stays used. False when there is nothing to end.';

do $verify$
declare
  v_differences text;
begin
  select string_agg(format(E'\n- %s\n  expected: %s\n  actual: %s', item, coalesce(expected, 'nothing'), coalesce(actual, 'nothing')), '')
    into v_differences
  from public.billing_schema_differences();
  if v_differences is not null then
    raise exception 'The billing tables differ from @emk/billing. Nothing was changed.%', v_differences;
  end if;
end;
$verify$;

