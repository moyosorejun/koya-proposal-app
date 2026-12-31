-- Third migration: security hardening from the 31 Dec audit (decision D53).
-- Run once in the Supabase SQL Editor, AFTER the two earlier migrations.
-- All-or-nothing: if any statement fails, nothing is applied (D20).
-- No table, column or row is added, changed or removed: only read policies and two functions.

begin;

-- 1. Reads need a Koya profile, not just any login in this Supabase project (audit H1) -----
-- Before: every read policy was "using (true)" for the authenticated role. This project is shared
-- with Week 2, so an old Week 2 account (no profile here) could call the Data API with the public
-- key and read every proposal, client email and client link token. Now a row is visible only to
-- someone whose login has a profile in this app (salesperson or approver).

drop policy "Signed-in users can read profiles" on public.profiles;
create policy "Koya users can read profiles" on public.profiles
  for select to authenticated using ((select private.user_role()) is not null);

drop policy "Signed-in users can read proposals" on public.proposals;
create policy "Koya users can read proposals" on public.proposals
  for select to authenticated using ((select private.user_role()) is not null);

drop policy "Signed-in users can read proposal sections" on public.proposal_sections;
create policy "Koya users can read proposal sections" on public.proposal_sections
  for select to authenticated using ((select private.user_role()) is not null);

drop policy "Signed-in users can read section versions" on public.section_versions;
create policy "Koya users can read section versions" on public.section_versions
  for select to authenticated using ((select private.user_role()) is not null);

drop policy "Signed-in users can read supporting materials" on public.supporting_materials;
create policy "Koya users can read supporting materials" on public.supporting_materials
  for select to authenticated using ((select private.user_role()) is not null);

drop policy "Signed-in users can read events" on public.proposal_events;
create policy "Koya users can read events" on public.proposal_events
  for select to authenticated using ((select private.user_role()) is not null);

drop policy "Signed-in users can read AI calls" on public.ai_calls;
create policy "Koya users can read AI calls" on public.ai_calls
  for select to authenticated using ((select private.user_role()) is not null);

drop policy "Signed-in users can read approval comments" on public.approval_comments;
create policy "Koya users can read approval comments" on public.approval_comments
  for select to authenticated using ((select private.user_role()) is not null);

drop policy "Signed-in users can read fact-check flags" on public.fact_check_flags;
create policy "Koya users can read fact-check flags" on public.fact_check_flags
  for select to authenticated using ((select private.user_role()) is not null);

drop policy "Signed-in users can read deliveries" on public.deliveries;
create policy "Koya users can read deliveries" on public.deliveries
  for select to authenticated using ((select private.user_role()) is not null);

drop policy "Signed-in users can read watchdog heartbeats" on public.watchdog_heartbeats;
create policy "Koya users can read watchdog heartbeats" on public.watchdog_heartbeats
  for select to authenticated using ((select private.user_role()) is not null);

-- 2. Anonymous logins never get a profile (audit H2) -------------------------------------
-- The trigger still gives each new real user a profile (the seed script then sets the role),
-- but an anonymous sign-in, if it were ever switched on for this project, gets nothing.
-- Public sign-up and anonymous sign-ins must also stay OFF in the dashboard (setup guide, step 2).

create or replace function private.koya_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(new.is_anonymous, false) then
    return new;
  end if;
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), new.email, 'New user'));
  return new;
end;
$$;

-- 3. Section text cannot change while a proposal is being sent or after it is sent (audit M1) ---
-- The app already clears the approval before writing an edit, so it never tries. This is the
-- database's own guarantee (CLAUDE.md rule 4): even the secret-key client cannot change what the
-- client receives once sending has started.

create function private.koya_block_section_edit_when_sent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  parent_status text;
begin
  select p.status into parent_status from public.proposals p where p.id = new.proposal_id for share;
  if parent_status in ('sending', 'sent') and new.content is distinct from old.content then
    raise exception 'Proposal % is % and its text can no longer change.', new.proposal_id, parent_status
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function private.koya_block_section_edit_when_sent() from public;

create trigger koya_block_section_edit_when_sent
  before update on public.proposal_sections
  for each row execute function private.koya_block_section_edit_when_sent();

commit;

-- Check (optional, after Run): should list 11 policies named "Koya users can read ..." plus the admin one.
-- select tablename, policyname from pg_policies where schemaname = 'public' order by tablename;
