-- Second migration: client view tracking (A23) and link expiry (A25). Decisions D25, D26.
-- Run once in the Supabase SQL Editor, AFTER 20261228120000_phase1_foundation.sql.
-- All-or-nothing: if any statement fails, nothing is applied (D20).
--
-- Note on event types: proposal_events.type is checked by a pattern (lower_snake_case,
-- up to 64 characters), not by a list. So the new types client_viewed, notification_failed,
-- link_expired and accepted are already allowed and need no change here.

begin;

-- 1. New columns on proposals ------------------------------------------------

alter table public.proposals
  -- A25: null until the proposal is sent. The send step sets it to 30 days after sending.
  add column expires_at       timestamptz,
  -- A23: when the client first opened the link, and how many client views since.
  add column first_viewed_at  timestamptz,
  add column view_count       integer not null default 0;

alter table public.proposals
  add constraint proposals_view_count_not_negative
    check (view_count >= 0),
  -- "Viewed" and the count always agree: no count without a first view, no first view without a count.
  add constraint proposals_views_consistent
    check ((view_count = 0) = (first_viewed_at is null)),
  -- Only a sent proposal can be viewed by the client.
  add constraint proposals_viewed_only_after_send
    check (first_viewed_at is null or sent_at is not null),
  -- expires_at stays null until sending, and always ends after the send time.
  add constraint proposals_expiry_after_send
    check (expires_at is null or (sent_at is not null and expires_at > sent_at));

-- 2. Counting a client view atomically ---------------------------------------
-- One UPDATE does everything: the database adds 1 to the stored value
-- (view_count = view_count + 1), never read-then-write. Two clients opening the
-- link at the same moment are queued by the row lock, so both views are counted
-- and exactly one of them is reported as the first view.
-- It only counts a live link: status sent, not revoked, not expired.
-- Returns no row when the link is not live (the page then shows "expired" or "not found").
-- Team members opening the link are filtered out in app code before this is called (E44).

create function public.record_client_view(p_proposal_id uuid)
returns table (is_first_view boolean, total_views integer)
language sql
volatile
security invoker
set search_path = ''
as $$
  update public.proposals as p
     set view_count      = p.view_count + 1,
         first_viewed_at = coalesce(p.first_viewed_at, now())
   where p.id = p_proposal_id
     and p.status = 'sent'
     and p.share_revoked = false
     and (p.expires_at is null or p.expires_at > now())
  returning (p.view_count = 1), p.view_count;
$$;

comment on function public.record_client_view(uuid) is
  'A23/E44: counts one client view atomically. Server only (service_role).';

-- Only the server (secret key) may call it. Signed-in users and visitors cannot.
revoke all on function public.record_client_view(uuid) from public, anon, authenticated;
grant execute on function public.record_client_view(uuid) to service_role;

-- 3. Grants ------------------------------------------------------------------
-- No change needed: the table-level grants from the first migration
-- (authenticated: select; service_role: select, insert, update, delete) cover new columns.

commit;
