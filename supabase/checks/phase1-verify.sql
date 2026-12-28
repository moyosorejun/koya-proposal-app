-- =====================================================================
-- Phase 1 check (read-only: changes nothing)
-- Run after the migration and demo-roles.sql: SQL Editor > New query >
-- paste > Run. The SQL Editor shows one result table. Every row should say
-- OK in the "result" column. Any "CHECK THIS" row: copy that row (no keys,
-- no passwords) and tell Claude Code.
-- =====================================================================

with expected_tables (name) as (
  values ('profiles'), ('proposals'), ('proposal_sections'), ('section_versions'),
         ('supporting_materials'), ('proposal_events'), ('ai_calls'), ('approval_comments'),
         ('fact_check_flags'), ('deliveries'), ('watchdog_heartbeats'), ('test_mode_flags')
),
grants as (
  select g.table_name, g.grantee,
         string_agg(g.privilege_type, ',' order by g.privilege_type) as privileges
  from information_schema.role_table_grants g
  where g.table_schema = 'public' and g.grantee in ('anon', 'authenticated', 'service_role')
  group by g.table_name, g.grantee
),
demo as (
  select lower(u.email) as email, p.role || ' / admin=' || p.is_admin as role_admin
  from public.profiles p
  join auth.users u on u.id = p.id
),
checks (n, item, expected, actual) as (
  -- 1. Every table exists and has Row Level Security switched on.
  select 1, 'RLS on: ' || t.name, 'true',
         coalesce((select c.relrowsecurity::text from pg_class c
                   where c.relname = t.name and c.relnamespace = 'public'::regnamespace and c.relkind = 'r'),
                  'table missing')
  from expected_tables t
  union all
  -- 2. Signed-in users can only read.
  select 2, 'authenticated privileges: ' || t.name, 'SELECT',
         coalesce((select privileges from grants where table_name = t.name and grantee = 'authenticated'), 'none')
  from expected_tables t
  union all
  -- 3. Signed-out visitors get nothing.
  select 3, 'anon privileges: ' || t.name, 'none',
         coalesce((select privileges from grants where table_name = t.name and grantee = 'anon'), 'none')
  from expected_tables t
  union all
  -- 4. The server's secret key can read and write.
  select 4, 'service_role privileges: ' || t.name, 'DELETE,INSERT,SELECT,UPDATE',
         coalesce((select privileges from grants where table_name = t.name and grantee = 'service_role'), 'none')
  from expected_tables t
  union all
  -- 5. Exactly one read policy per table, and no write policies at all.
  select 5, 'read policies: ' || t.name, '1',
         (select count(*)::text from pg_policies p where p.schemaname = 'public' and p.tablename = t.name and p.cmd = 'SELECT')
  from expected_tables t
  union all
  select 6, 'write policies: ' || t.name, '0',
         (select count(*)::text from pg_policies p where p.schemaname = 'public' and p.tablename = t.name and p.cmd <> 'SELECT')
  from expected_tables t
  union all
  -- 7. D24: signed-in users can USE the private schema (for is_admin), and nothing more.
  select 7, 'authenticated has USAGE on schema private', 'true',
         has_schema_privilege('authenticated', 'private', 'USAGE')::text
  union all
  select 7, 'anon has USAGE on schema private', 'false',
         has_schema_privilege('anon', 'private', 'USAGE')::text
  union all
  select 7, 'authenticated table grants inside schema private', '0',
         (select count(*)::text from information_schema.role_table_grants
          where table_schema = 'private' and grantee = 'authenticated')
  union all
  select 7, 'authenticated can run private.is_admin()', 'true',
         has_function_privilege('authenticated', 'private.is_admin()', 'EXECUTE')::text
  union all
  select 7, 'anon can run private.is_admin()', 'false',
         has_function_privilege('anon', 'private.is_admin()', 'EXECUTE')::text
  union all
  select 7, 'authenticated can run private.user_role()', 'true',
         has_function_privilege('authenticated', 'private.user_role()', 'EXECUTE')::text
  union all
  -- 8. The profile trigger exists.
  select 8, 'profile trigger on auth.users', 'koya_on_auth_user_created',
         coalesce((select tgname::text from pg_trigger
                   where tgrelid = 'auth.users'::regclass and tgname = 'koya_on_auth_user_created'), 'missing')
  union all
  -- 9. The two demo accounts have the right roles.
  select 9, 'demo salesperson koyaops+sales@gmail.com', 'salesperson / admin=false',
         coalesce((select role_admin from demo where email = 'koyaops+sales@gmail.com'), 'not found')
  union all
  select 9, 'demo approver koyaops+approver@gmail.com', 'approver / admin=true',
         coalesce((select role_admin from demo where email = 'koyaops+approver@gmail.com'), 'not found')
)
select n, item, expected, actual,
       case when expected = actual then 'OK' else 'CHECK THIS' end as result
from checks
order by (expected = actual), n, item;  -- problems first
