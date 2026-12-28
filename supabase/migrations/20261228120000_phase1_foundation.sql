-- =====================================================================
-- Koya Proposal App: Phase 1 foundation
-- File: supabase/migrations/20261228120000_phase1_foundation.sql
--
-- How to run: Supabase dashboard > SQL Editor > New query > paste this
-- whole file > Run. Expected result: "Success. No rows returned".
--
-- All or nothing (D20): everything is inside one transaction. If any
-- statement fails (for example a table name already exists from Week 2),
-- nothing is applied. Fix the cause and run the whole file again.
--
-- Access model (D17, D18):
--   * Signed-in users (role "authenticated") can READ every table, except
--     test_mode_flags, which only admins can read.
--   * Nobody can WRITE from the browser: there are no insert, update or
--     delete grants or policies for signed-in users.
--   * Every change goes through server code that first checks the user and
--     their role, then writes with the server-only secret key
--     ("service_role").
--   * Signed-out visitors ("anon") get nothing at all. The client proposal
--     link (/p/<token>) is served by server code, not by the browser.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. A private schema for helper functions.
--    It is not exposed through the Data API, so nobody can call these
--    functions from the browser.
-- ---------------------------------------------------------------------
create schema if not exists private;

-- D24: signed-in users get USAGE on the schema (usage only: no access to
-- anything in it beyond the two functions granted below). Tested locally on
-- Postgres 18: the test_mode_flags policy works even without this grant,
-- because a policy stores a direct link to the function when it is created.
-- But calling the helper BY NAME (select private.is_admin()) as a signed-in
-- user fails with "permission denied for schema private" without it.
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------

-- One row per app user, linked to the Supabase Auth user.
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null check (char_length(full_name) between 1 and 200),
  role        text not null default 'salesperson' check (role in ('salesperson', 'approver')),
  is_admin    boolean not null default false,  -- D2: health page and TEST MODE
  created_at  timestamptz not null default now()
);

-- One row per proposal. "intake" keeps all 11 form fields exactly as entered.
create table public.proposals (
  id                    uuid primary key default gen_random_uuid(),
  created_by            uuid not null references public.profiles (id),
  client_name           text not null,
  client_email          text not null check (client_email like '%_@_%'),
  company_name          text not null,
  date_of_call          date not null,
  salesperson_name      text not null,
  intake                jsonb not null,
  status                text not null default 'draft' check (status in (
                          'draft', 'generating', 'generation_failed', 'in_review',
                          'pending_approval', 'approved', 'sending', 'send_failed', 'sent')),
  status_changed_at     timestamptz not null default now(),  -- for the stuck check (A20)
  approved_by           uuid references public.profiles (id),
  approved_at           timestamptz,
  approved_fingerprint  text,
  share_token           text unique,
  share_revoked         boolean not null default false,
  pdf_path              text,
  sent_at               timestamptz,
  last_error            text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),

  -- A2: a salesperson can never approve their own proposal, even by mistake in code.
  constraint proposals_no_self_approval check (approved_by is null or approved_by <> created_by),
  -- Hard rule 4: approved, sending, send_failed and sent always carry a full approval record.
  constraint proposals_approval_complete check (
    status not in ('approved', 'sending', 'send_failed', 'sent')
    or (approved_by is not null and approved_at is not null and approved_fingerprint is not null)),
  -- A sent proposal always has a client link and a sent time.
  constraint proposals_sent_complete check (
    status <> 'sent' or (share_token is not null and sent_at is not null))
);

create index proposals_status_idx       on public.proposals (status);
create index proposals_created_by_idx   on public.proposals (created_by);
create index proposals_approved_by_idx  on public.proposals (approved_by);
-- A18: fast "open proposal for this client already?" check.
create index proposals_client_idx       on public.proposals (lower(client_email), lower(company_name), created_at desc);

-- The 7 sections of each proposal (current content).
create table public.proposal_sections (
  id               uuid primary key default gen_random_uuid(),
  proposal_id      uuid not null references public.proposals (id) on delete cascade,
  key              text not null check (key in (
                     'introduction', 'project_scope', 'recommended_approach',
                     'deliverables', 'timeline', 'pricing', 'next_steps')),
  position         smallint not null check (position between 1 and 7),
  content          text not null default '',
  current_version  integer not null default 0 check (current_version >= 0),
  locked_at        timestamptz,  -- section-level run lock for regeneration (D5)
  updated_at       timestamptz not null default now(),
  unique (proposal_id, key),
  unique (proposal_id, position)
);

-- Every version of every section. History is never deleted (A7).
create table public.section_versions (
  id           uuid primary key default gen_random_uuid(),
  section_id   uuid not null references public.proposal_sections (id) on delete cascade,
  version      integer not null check (version >= 1),
  content      text not null,
  source       text not null check (source in ('ai_generate', 'ai_regenerate', 'human_edit', 'restore')),
  instruction  text,
  created_by   uuid not null references public.profiles (id),
  created_at   timestamptz not null default now(),
  unique (section_id, version)
);
create index section_versions_created_by_idx on public.section_versions (created_by);

-- Pasted notes or uploaded files used as reference data (R4, A13).
create table public.supporting_materials (
  id              uuid primary key default gen_random_uuid(),
  proposal_id     uuid not null references public.proposals (id) on delete cascade,
  kind            text not null check (kind in ('text', 'file')),
  filename        text,
  storage_path    text,
  extracted_text  text not null default '' check (char_length(extracted_text) <= 20000),
  created_by      uuid not null references public.profiles (id),
  created_at      timestamptz not null default now(),
  constraint supporting_materials_file_complete check (
    kind = 'text' or (filename is not null and storage_path is not null))
);
create index supporting_materials_proposal_idx on public.supporting_materials (proposal_id);
create index supporting_materials_created_by_idx on public.supporting_materials (created_by);

-- The central log (R8, hard rule 6). Proposal and actor are optional:
-- system events (watchdog, TEST MODE, sign-in attempts) may have neither.
-- "on delete restrict": a proposal with history cannot be deleted.
create table public.proposal_events (
  id           uuid primary key default gen_random_uuid(),
  proposal_id  uuid references public.proposals (id) on delete restrict,
  actor_id     uuid references public.profiles (id),
  type         text not null check (type ~ '^[a-z][a-z0-9_]*$' and char_length(type) <= 64),
  status       text not null check (status in ('success', 'error', 'info')),
  message      text not null check (char_length(message) between 1 and 2000),
  detail       jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index proposal_events_proposal_idx on public.proposal_events (proposal_id, created_at desc);
create index proposal_events_created_idx  on public.proposal_events (created_at desc);
create index proposal_events_actor_idx    on public.proposal_events (actor_id);

-- Every Claude API call (hard rule 6, A11). "output" keeps the raw model
-- output so a failed save can be recovered without a second call (A19, E40).
create table public.ai_calls (
  id             uuid primary key default gen_random_uuid(),
  proposal_id    uuid not null references public.proposals (id) on delete restrict,
  section_key    text check (section_key is null or section_key in (
                   'introduction', 'project_scope', 'recommended_approach',
                   'deliverables', 'timeline', 'pricing', 'next_steps')),
  model          text not null,
  input_tokens   integer not null default 0 check (input_tokens >= 0),
  output_tokens  integer not null default 0 check (output_tokens >= 0),
  cost_usd       numeric(10, 6) not null default 0 check (cost_usd >= 0),
  duration_ms    integer not null default 0 check (duration_ms >= 0),
  attempts       smallint not null default 1 check (attempts between 1 and 10),
  status         text not null check (status in ('success', 'error')),
  error_code     text,
  output         text,
  created_by     uuid not null references public.profiles (id),
  created_at     timestamptz not null default now()
);
create index ai_calls_proposal_idx   on public.ai_calls (proposal_id, created_at desc);
create index ai_calls_created_idx    on public.ai_calls (created_at desc);
create index ai_calls_created_by_idx on public.ai_calls (created_by);

-- Approver comments, e.g. "Request changes" (A16).
create table public.approval_comments (
  id           uuid primary key default gen_random_uuid(),
  proposal_id  uuid not null references public.proposals (id) on delete cascade,
  author_id    uuid not null references public.profiles (id),
  body         text not null check (char_length(body) between 1 and 2000),
  created_at   timestamptz not null default now()
);
create index approval_comments_proposal_idx on public.approval_comments (proposal_id, created_at);
create index approval_comments_author_idx   on public.approval_comments (author_id);

-- Prices, dates or numbers in the draft that were not found in the inputs (A6, D4).
-- A flag can only be dismissed by a named person with a reason.
create table public.fact_check_flags (
  id              uuid primary key default gen_random_uuid(),
  proposal_id     uuid not null references public.proposals (id) on delete cascade,
  section_id      uuid not null references public.proposal_sections (id) on delete cascade,
  flagged_value   text not null,
  reason          text not null,
  status          text not null default 'open' check (status in ('open', 'dismissed')),
  dismissed_by    uuid references public.profiles (id),
  dismiss_reason  text,
  dismissed_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint fact_check_flags_dismissal_complete check (
    (status = 'open' and dismissed_by is null and dismiss_reason is null and dismissed_at is null)
    or (status = 'dismissed' and dismissed_by is not null and char_length(dismiss_reason) > 0 and dismissed_at is not null))
);
create index fact_check_flags_proposal_idx on public.fact_check_flags (proposal_id, status);
create index fact_check_flags_section_idx  on public.fact_check_flags (section_id);
create index fact_check_flags_dismissed_by_idx on public.fact_check_flags (dismissed_by);

-- One row per send attempt (D4, D7).
create table public.deliveries (
  id                    uuid primary key default gen_random_uuid(),
  proposal_id           uuid not null references public.proposals (id) on delete restrict,
  approved_fingerprint  text not null,
  status                text not null default 'sending' check (status in ('sending', 'sent', 'failed', 'uncertain')),
  smtp_message_id       text,
  error_code            text,
  attempt               smallint not null default 1 check (attempt >= 1),
  initiated_by          uuid not null references public.profiles (id),  -- who clicked Send (R8)
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint deliveries_sent_has_message_id check (status <> 'sent' or smtp_message_id is not null)
);
-- The duplicate-email guard (A18, E39): at most ONE sent email per approved version.
create unique index deliveries_one_sent_per_version
  on public.deliveries (proposal_id, approved_fingerprint) where status = 'sent';
create index deliveries_proposal_idx     on public.deliveries (proposal_id, created_at desc);
create index deliveries_initiated_by_idx on public.deliveries (initiated_by);

-- One row each time the scheduled watchdog runs (A20). A missing recent row
-- means the cron did not run. Page-load stuck fixes are logged as events instead.
create table public.watchdog_heartbeats (
  id           uuid primary key default gen_random_uuid(),
  ran_at       timestamptz not null default now(),
  source       text not null check (source in ('cron', 'manual')),
  stuck_found  integer not null default 0 check (stuck_found >= 0),
  stuck_fixed  integer not null default 0 check (stuck_fixed >= 0),
  ok           boolean not null,
  error        text,
  duration_ms  integer not null default 0 check (duration_ms >= 0)
);
create index watchdog_heartbeats_ran_at_idx on public.watchdog_heartbeats (ran_at desc);

-- TEST MODE (A22, D2): an admin "arms" one forced failure. It affects only
-- the next matching action, then is marked consumed. It expires after
-- 15 minutes so a forgotten flag cannot break a real send later.
create table public.test_mode_flags (
  id                       uuid primary key default gen_random_uuid(),
  failure_kind             text not null check (failure_kind in ('ai_generate', 'ai_regenerate', 'smtp', 'pdf', 'db_save')),
  armed_by                 uuid not null references public.profiles (id),
  armed_at                 timestamptz not null default now(),
  expires_at               timestamptz not null default (now() + interval '15 minutes'),
  consumed_at              timestamptz,
  consumed_by_proposal_id  uuid references public.proposals (id) on delete set null,
  cancelled_at             timestamptz,  -- disarmed by an admin, or cleared after expiry
  constraint test_mode_flags_expiry_after_arming check (expires_at > armed_at),
  constraint test_mode_flags_used_or_cancelled check (consumed_at is null or cancelled_at is null)
);
-- Only one armed (not used, not cancelled) flag per kind at a time.
create unique index test_mode_flags_one_armed_per_kind
  on public.test_mode_flags (failure_kind) where consumed_at is null and cancelled_at is null;
create index test_mode_flags_armed_by_idx on public.test_mode_flags (armed_by);
create index test_mode_flags_proposal_idx on public.test_mode_flags (consumed_by_proposal_id);

-- ---------------------------------------------------------------------
-- 3. Helper functions (private schema, fixed empty search_path)
-- ---------------------------------------------------------------------

-- Keeps updated_at correct on every change (the E20 last-write check relies on it).
create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Records when a proposal's status last changed (for the stuck check, A20).
create function private.set_status_changed_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    new.status_changed_at = now();
  end if;
  return new;
end;
$$;

-- The signed-in user's role ('salesperson' or 'approver'), or null. D19: not
-- called current_role, which is a reserved word in Postgres.
create function private.user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role from public.profiles p where p.id = (select auth.uid());
$$;

-- True only when the signed-in user has is_admin = true.
create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = (select auth.uid())), false);
$$;

-- Creates a profile for every new Auth user (default: salesperson, not admin).
-- Roles are then set by supabase/seed/demo-roles.sql. Named koya_* so it
-- cannot clash with anything left from Week 2.
create function private.koya_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), new.email, 'New user'));
  return new;
end;
$$;

-- Only signed-in users may run the two read helpers. Nobody calls the
-- trigger functions directly (triggers still fire).
revoke execute on function private.user_role()             from public;
revoke execute on function private.is_admin()              from public;
revoke execute on function private.set_updated_at()        from public;
revoke execute on function private.set_status_changed_at() from public;
revoke execute on function private.koya_handle_new_user()  from public;
grant  execute on function private.user_role() to authenticated;
grant  execute on function private.is_admin()  to authenticated;

-- ---------------------------------------------------------------------
-- 4. Triggers
-- ---------------------------------------------------------------------
create trigger koya_on_auth_user_created
  after insert on auth.users
  for each row execute function private.koya_handle_new_user();

create trigger proposals_set_updated_at         before update on public.proposals         for each row execute function private.set_updated_at();
create trigger proposals_set_status_changed_at  before update on public.proposals         for each row execute function private.set_status_changed_at();
create trigger proposal_sections_set_updated_at before update on public.proposal_sections for each row execute function private.set_updated_at();
create trigger fact_check_flags_set_updated_at  before update on public.fact_check_flags  for each row execute function private.set_updated_at();
create trigger deliveries_set_updated_at        before update on public.deliveries        for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------
-- 5. Row Level Security, grants and policies
--    For each table: RLS on; remove every default privilege; signed-in
--    users may SELECT; the server's secret key (service_role) may read and
--    write. anon gets nothing.
-- ---------------------------------------------------------------------

-- profiles
alter table public.profiles enable row level security;
revoke all on table public.profiles from anon, authenticated, service_role;
grant select on table public.profiles to authenticated;
grant select, insert, update, delete on table public.profiles to service_role;
create policy "Signed-in users can read profiles" on public.profiles
  for select to authenticated using (true);

-- proposals
alter table public.proposals enable row level security;
revoke all on table public.proposals from anon, authenticated, service_role;
grant select on table public.proposals to authenticated;
grant select, insert, update, delete on table public.proposals to service_role;
create policy "Signed-in users can read proposals" on public.proposals
  for select to authenticated using (true);

-- proposal_sections
alter table public.proposal_sections enable row level security;
revoke all on table public.proposal_sections from anon, authenticated, service_role;
grant select on table public.proposal_sections to authenticated;
grant select, insert, update, delete on table public.proposal_sections to service_role;
create policy "Signed-in users can read proposal sections" on public.proposal_sections
  for select to authenticated using (true);

-- section_versions
alter table public.section_versions enable row level security;
revoke all on table public.section_versions from anon, authenticated, service_role;
grant select on table public.section_versions to authenticated;
grant select, insert, update, delete on table public.section_versions to service_role;
create policy "Signed-in users can read section versions" on public.section_versions
  for select to authenticated using (true);

-- supporting_materials
alter table public.supporting_materials enable row level security;
revoke all on table public.supporting_materials from anon, authenticated, service_role;
grant select on table public.supporting_materials to authenticated;
grant select, insert, update, delete on table public.supporting_materials to service_role;
create policy "Signed-in users can read supporting materials" on public.supporting_materials
  for select to authenticated using (true);

-- proposal_events
alter table public.proposal_events enable row level security;
revoke all on table public.proposal_events from anon, authenticated, service_role;
grant select on table public.proposal_events to authenticated;
grant select, insert, update, delete on table public.proposal_events to service_role;
create policy "Signed-in users can read events" on public.proposal_events
  for select to authenticated using (true);

-- ai_calls
alter table public.ai_calls enable row level security;
revoke all on table public.ai_calls from anon, authenticated, service_role;
grant select on table public.ai_calls to authenticated;
grant select, insert, update, delete on table public.ai_calls to service_role;
create policy "Signed-in users can read AI calls" on public.ai_calls
  for select to authenticated using (true);

-- approval_comments
alter table public.approval_comments enable row level security;
revoke all on table public.approval_comments from anon, authenticated, service_role;
grant select on table public.approval_comments to authenticated;
grant select, insert, update, delete on table public.approval_comments to service_role;
create policy "Signed-in users can read approval comments" on public.approval_comments
  for select to authenticated using (true);

-- fact_check_flags
alter table public.fact_check_flags enable row level security;
revoke all on table public.fact_check_flags from anon, authenticated, service_role;
grant select on table public.fact_check_flags to authenticated;
grant select, insert, update, delete on table public.fact_check_flags to service_role;
create policy "Signed-in users can read fact-check flags" on public.fact_check_flags
  for select to authenticated using (true);

-- deliveries
alter table public.deliveries enable row level security;
revoke all on table public.deliveries from anon, authenticated, service_role;
grant select on table public.deliveries to authenticated;
grant select, insert, update, delete on table public.deliveries to service_role;
create policy "Signed-in users can read deliveries" on public.deliveries
  for select to authenticated using (true);

-- watchdog_heartbeats
alter table public.watchdog_heartbeats enable row level security;
revoke all on table public.watchdog_heartbeats from anon, authenticated, service_role;
grant select on table public.watchdog_heartbeats to authenticated;
grant select, insert, update, delete on table public.watchdog_heartbeats to service_role;
create policy "Signed-in users can read watchdog heartbeats" on public.watchdog_heartbeats
  for select to authenticated using (true);

-- test_mode_flags: admins only (D2)
alter table public.test_mode_flags enable row level security;
revoke all on table public.test_mode_flags from anon, authenticated, service_role;
grant select on table public.test_mode_flags to authenticated;
grant select, insert, update, delete on table public.test_mode_flags to service_role;
create policy "Only admins can read TEST MODE flags" on public.test_mode_flags
  for select to authenticated using ((select private.is_admin()));

commit;
