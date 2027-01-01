-- Sixth migration: a separate Admin role (decision D62, 1 Jan).
-- Run once in the Supabase SQL Editor, AFTER creating the admin login in
-- Authentication > Users > Add user (koyaops+admin@gmail.com, "Auto Confirm User" ticked).
-- All-or-nothing: if the admin login does not exist yet, nothing changes, so the app is
-- never left without an admin.
--
-- What changes:
-- 1. profiles.role may now be 'admin' as well as 'salesperson' and 'approver'. No row is
--    removed and no column is added; only the allowed values grow.
-- 2. The admin login becomes role 'admin' with is_admin = true.
-- 3. Nobody else keeps admin rights: Ada goes back to being an approver only.

begin;

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('salesperson', 'approver', 'admin'));

do $$
declare
  admin_id uuid;
begin
  select u.id into admin_id from auth.users u where lower(u.email) = 'koyaops+admin@gmail.com';
  if admin_id is null then
    raise exception 'Create the login koyaops+admin@gmail.com in Authentication > Users first, then run this again.';
  end if;
  insert into public.profiles (id, full_name, role, is_admin)
  values (admin_id, 'Kemi Adeyemi', 'admin', true)
  on conflict (id) do update set full_name = 'Kemi Adeyemi', role = 'admin', is_admin = true;
  update public.profiles set is_admin = false where id <> admin_id;
end;
$$;

commit;
