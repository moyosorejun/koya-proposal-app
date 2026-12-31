-- Fourth migration: Phase 3 (decisions D42, D46, D55).
-- Run once in the Supabase SQL Editor, AFTER the three earlier migrations.
-- All-or-nothing: if any statement fails, nothing is applied (D20).
-- No existing row is deleted or changed except as noted (ai_calls rows get purpose 'generate').

begin;

-- 1. Uploaded documents keep only their text, not the file (D46) ----------------------------
-- Before: a 'file' row needed a storage_path. We store the extracted text and the file name only,
-- so there is no Storage bucket to secure.
alter table public.supporting_materials drop constraint supporting_materials_file_complete;
alter table public.supporting_materials add constraint supporting_materials_file_complete
  check (kind = 'text' or filename is not null);

-- 2. AI calls: what each call was for, and calls made before a proposal exists (D46) ----------
-- "Fill from document" runs on the intake form, before the proposal is saved, so it has no proposal yet.
alter table public.ai_calls alter column proposal_id drop not null;
alter table public.ai_calls add column purpose text not null default 'generate'
  check (purpose in ('generate', 'regenerate', 'fill', 'repair'));
-- A regeneration or repair always belongs to a proposal; only a fill may have none.
alter table public.ai_calls add constraint ai_calls_proposal_unless_fill
  check (proposal_id is not null or purpose = 'fill');
create index ai_calls_purpose_idx on public.ai_calls (purpose, created_at desc);

-- 3. Standard terms, set once by an admin and offered on the intake (D42) --------------------
create table public.standard_terms (
  id          uuid primary key default gen_random_uuid(),
  label       text not null check (char_length(label) between 1 and 60),
  body        text not null check (char_length(body) between 1 and 500),
  position    smallint not null default 1 check (position between 1 and 50),
  active      boolean not null default true,
  updated_by  uuid references public.profiles (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index standard_terms_position_idx on public.standard_terms (position);
create index standard_terms_updated_by_idx on public.standard_terms (updated_by);
create trigger standard_terms_set_updated_at before update on public.standard_terms
  for each row execute function private.set_updated_at();

alter table public.standard_terms enable row level security;
revoke all on table public.standard_terms from anon, authenticated, service_role;
grant select on table public.standard_terms to authenticated;
grant select, insert, update, delete on table public.standard_terms to service_role;
create policy "Koya users can read standard terms" on public.standard_terms
  for select to authenticated using ((select private.user_role()) is not null);

-- Examples only, until Koya supplies real rates (D42). An admin edits them on /admin/terms.
insert into public.standard_terms (label, body, position) values
  ('Permanent placement fee', 'Permanent placement fee: 18% of first-year base salary per hire, invoiced on the candidate''s start date.', 1),
  ('Replacement guarantee', 'Replacement guarantee: if a placed candidate leaves within 12 weeks, we find a replacement at no extra fee.', 2),
  ('VAT', 'All fees are subject to VAT at 20%.', 3),
  ('Payment terms', 'Payment terms: 30 days from the invoice date.', 4);

-- 4. TEST MODE can also force an approval failure and a logging failure (PRD test 7, Phase 4) --
alter table public.test_mode_flags drop constraint test_mode_flags_failure_kind_check;
alter table public.test_mode_flags add constraint test_mode_flags_failure_kind_check
  check (failure_kind in ('ai_generate', 'ai_regenerate', 'smtp', 'pdf', 'db_save', 'approval', 'logging'));

commit;

-- Check (optional, after Run):
-- select purpose, count(*) from public.ai_calls group by purpose;      -- existing rows show 'generate'
-- select label from public.standard_terms order by position;            -- 4 example terms
