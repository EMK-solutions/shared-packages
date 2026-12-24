-- The roles of Supabase, for a new and empty server only.
-- No "if not exists": on a database of Supabase this file fails at its first statement.

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

-- Runs the migrations. Like the role "postgres" of Supabase, it is no superuser and bypasses row security.
create role migrator login password 'migrator' nosuperuser bypassrls createrole;
