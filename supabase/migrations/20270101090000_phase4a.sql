-- Fifth migration: Phase 4a, failure paths for every source (decision D56).
-- Run once in the Supabase SQL Editor, AFTER the four earlier migrations.
-- All-or-nothing: if any statement fails, nothing is applied (D20).
-- No existing row is deleted or changed.

begin;

-- 1. A fill's JSON repair call has no proposal yet, like the fill itself ------------------
-- Before: only purpose 'fill' could have no proposal, so the paid repair call after a fill
-- could never be recorded (the insert was refused). Found in the Phase 4a source review.
alter table public.ai_calls drop constraint ai_calls_proposal_unless_fill;
alter table public.ai_calls add constraint ai_calls_proposal_unless_fill
  check (proposal_id is not null or purpose in ('fill', 'repair'));

-- 2. More failures TEST MODE can force (PRD test 7, E39, E41) -----------------------------
-- smtp_uncertain: the email may have gone (timeout after sending), so Retry needs the tick box.
-- ai_fill: Fill from document fails. auth: the admin's next sign-in finds the sign-in service down.
-- stuck: a generation stops as if the server was killed, so the stuck check can be shown live.
alter table public.test_mode_flags drop constraint test_mode_flags_failure_kind_check;
alter table public.test_mode_flags add constraint test_mode_flags_failure_kind_check
  check (failure_kind in (
    'ai_generate', 'ai_regenerate', 'ai_fill', 'smtp', 'smtp_uncertain', 'pdf',
    'db_save', 'approval', 'logging', 'auth', 'stuck'
  ));

-- 3. A logging failure is kept apart from the real failure reason --------------------------
-- Before: when an event could not be written, its error overwrote proposals.last_error, which
-- is exactly the message the page shows for a failed generation or send.
alter table public.proposals add column last_logging_error text
  check (last_logging_error is null or char_length(last_logging_error) <= 600);

commit;

-- Check (optional, after Run): both should return one row.
-- select conname from pg_constraint where conname = 'ai_calls_proposal_unless_fill' and pg_get_constraintdef(oid) like '%repair%';
-- select column_name from information_schema.columns where table_name = 'proposals' and column_name = 'last_logging_error';
