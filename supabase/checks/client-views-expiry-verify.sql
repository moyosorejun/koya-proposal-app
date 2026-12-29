-- =====================================================================
-- Second migration check (read-only: changes nothing)
-- Run after 20261229120000_client_views_and_expiry.sql: SQL Editor >
-- New query > paste > Run. Every row should say OK in the "result"
-- column. Any "CHECK THIS" row: copy that row and tell Claude Code.
-- =====================================================================

with cols as (
  select c.column_name, c.data_type, c.is_nullable, c.column_default
  from information_schema.columns c
  where c.table_schema = 'public' and c.table_name = 'proposals'
),
fn as (
  select p.oid, p.prosecdef, p.provolatile, p.proconfig
  from pg_proc p
  where p.proname = 'record_client_view' and p.pronamespace = 'public'::regnamespace
),
checks (n, item, expected, actual) as (
  -- 1. The three new columns, with the right type and default.
  select 1, 'column proposals.expires_at', 'timestamp with time zone, nullable, no default',
         coalesce((select data_type || ', ' || case is_nullable when 'YES' then 'nullable' else 'not null' end
                          || ', ' || coalesce('default ' || column_default, 'no default')
                   from cols where column_name = 'expires_at'), 'missing')
  union all
  select 1, 'column proposals.first_viewed_at', 'timestamp with time zone, nullable, no default',
         coalesce((select data_type || ', ' || case is_nullable when 'YES' then 'nullable' else 'not null' end
                          || ', ' || coalesce('default ' || column_default, 'no default')
                   from cols where column_name = 'first_viewed_at'), 'missing')
  union all
  select 1, 'column proposals.view_count', 'integer, not null, default 0',
         coalesce((select data_type || ', ' || case is_nullable when 'YES' then 'nullable' else 'not null' end
                          || ', ' || coalesce('default ' || column_default, 'no default')
                   from cols where column_name = 'view_count'), 'missing')
  union all
  -- 2. The four rules on those columns.
  select 2, 'constraint ' || x.name, 'present',
         case when exists (select 1 from pg_constraint k
                           where k.conrelid = 'public.proposals'::regclass and k.conname = x.name)
              then 'present' else 'missing' end
  from (values ('proposals_view_count_not_negative'), ('proposals_views_consistent'),
               ('proposals_viewed_only_after_send'), ('proposals_expiry_after_send')) as x(name)
  union all
  -- 3. The view counter function: exists, runs as the caller, fixed search_path.
  select 3, 'function public.record_client_view(uuid)', 'present',
         case when exists (select 1 from fn) then 'present' else 'missing' end
  union all
  select 3, 'record_client_view runs as the caller (not security definer)', 'false',
         coalesce((select prosecdef::text from fn), 'missing')
  union all
  select 3, 'record_client_view has a fixed search_path', 'search_path=""',
         coalesce((select array_to_string(proconfig, ',') from fn), 'not set')
  union all
  -- 4. Only the server may call it.
  select 4, 'service_role can run record_client_view', 'true',
         coalesce((select has_function_privilege('service_role', oid, 'execute')::text from fn), 'missing')
  union all
  select 4, 'authenticated can run record_client_view', 'false',
         coalesce((select has_function_privilege('authenticated', oid, 'execute')::text from fn), 'missing')
  union all
  select 4, 'anon can run record_client_view', 'false',
         coalesce((select has_function_privilege('anon', oid, 'execute')::text from fn), 'missing')
  union all
  -- 5. Nothing else changed: proposals still has RLS and the same grants.
  select 5, 'RLS on: proposals', 'true',
         (select relrowsecurity::text from pg_class where oid = 'public.proposals'::regclass)
  union all
  select 5, 'authenticated can read the new columns', 'true',
         (has_column_privilege('authenticated', 'public.proposals', 'view_count', 'select')
          and has_column_privilege('authenticated', 'public.proposals', 'expires_at', 'select'))::text
  union all
  select 5, 'authenticated cannot change the new columns', 'false',
         (has_column_privilege('authenticated', 'public.proposals', 'view_count', 'update')
          or has_column_privilege('authenticated', 'public.proposals', 'expires_at', 'update'))::text
  union all
  select 5, 'service_role can change the new columns', 'true',
         (has_column_privilege('service_role', 'public.proposals', 'view_count', 'update')
          and has_column_privilege('service_role', 'public.proposals', 'expires_at', 'update'))::text
  union all
  -- 6. Event types are checked by a pattern on the live table, not a list, so the new
  --    types (client_viewed, notification_failed, link_expired, accepted) need no change.
  select 6, 'proposal_events.type is checked by a pattern, not a list', 'pattern',
         case
           when exists (select 1 from pg_constraint k
                        where k.conrelid = 'public.proposal_events'::regclass and k.contype = 'c'
                          and pg_get_constraintdef(k.oid) like '%(type = ANY%') then 'list (tell Claude Code)'
           when exists (select 1 from pg_constraint k
                        where k.conrelid = 'public.proposal_events'::regclass and k.contype = 'c'
                          and pg_get_constraintdef(k.oid) like '%type ~ ''^[a-z][a-z0-9\_]*$''%') then 'pattern'
           else 'not found'
         end
)
select n, item, expected, actual,
       case when actual = expected then 'OK' else 'CHECK THIS' end as result
from checks
order by (actual = expected), n, item;
