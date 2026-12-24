-- The database that each test database is a copy of: a small stand-in for the schema auth of Supabase.

create database account_template;
\connect account_template

create schema auth;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text
);

-- The person of the request. Supabase sets the claims in one of these two forms.
create function auth.uid() returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
  )::uuid
$$;

grant usage on schema auth, public to anon, authenticated, service_role, migrator;
grant all on auth.users to migrator;
grant create on schema public to migrator;
