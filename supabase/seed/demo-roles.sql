-- =====================================================================
-- Test accounts: realistic names, role shown as a badge (D2: two accounts only; D41: no "Demo" in names)
-- Run AFTER creating both users in Authentication > Users (with
-- "Auto Confirm User" ticked). Changes profile rows only, never passwords.
-- Safe to run more than once.
-- =====================================================================

do $$
declare
  changed integer;
begin
  update public.profiles p
     set full_name = 'Jordan Ellis', role = 'salesperson', is_admin = false
    from auth.users u
   where u.id = p.id and lower(u.email) = 'koyaops+sales@gmail.com';
  get diagnostics changed = row_count;
  if changed <> 1 then
    raise exception 'koyaops+sales@gmail.com not found. Create it in Authentication > Users first, then run this again.';
  end if;

  update public.profiles p
     set full_name = 'Ada Okoye', role = 'approver', is_admin = true
    from auth.users u
   where u.id = p.id and lower(u.email) = 'koyaops+approver@gmail.com';
  get diagnostics changed = row_count;
  if changed <> 1 then
    raise exception 'koyaops+approver@gmail.com not found. Create it in Authentication > Users first, then run this again.';
  end if;
end;
$$;

-- Shows the result (two rows expected).
select u.email, p.full_name, p.role, p.is_admin
from public.profiles p
join auth.users u on u.id = p.id
where lower(u.email) in ('koyaops+sales@gmail.com', 'koyaops+approver@gmail.com')
order by p.role desc;
