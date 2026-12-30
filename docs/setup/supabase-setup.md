# Supabase setup (Phase 1): what Mo does by hand

Project: `koya-week2`. Every SQL file goes into **SQL Editor > New query > paste > Run**. Never paste keys or passwords into a chat, a doc or a screenshot.

All three SQL files were tested before this was written, on a local Postgres 18 with stand-ins for Supabase's roles and `auth.users`:
- the verify query returned 81 of 81 OK;
- 18 behaviour tests passed (reads allowed, browser writes refused, no self-approval, one sent email per version, admin-only TEST MODE);
- a second run of the migration failed cleanly and changed nothing.

## 1. Pre-check for clashes with Week 2

Run this and tell Claude Code the names it lists (names only, no data):

```sql
select 'table' as kind, table_name as name from information_schema.tables where table_schema = 'public'
union all
select 'auth trigger', tgname::text from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal
union all
select 'private function', routine_name::text from information_schema.routines where routine_schema = 'private'
order by 1, 2;
```

Stop and decide together if any of these exist already:
- **Tables:** `profiles`, `proposals`, `proposal_sections`, `section_versions`, `supporting_materials`, `proposal_events`, `ai_calls`, `approval_comments`, `fact_check_flags`, `deliveries`, `watchdog_heartbeats`, `test_mode_flags`.
- **Trigger:** `koya_on_auth_user_created`.
- **Private functions:** `is_admin`, `user_role`, `set_updated_at`, `set_status_changed_at`, `koya_handle_new_user`.

Nothing gets dropped without your OK.

## 2. Turn off public sign-up

**Authentication > Sign In / Providers**: switch off **Allow new users to sign up**. Leave the **Email** provider on.

Heads-up: this setting covers the whole Supabase project, so it also applies to anything from Week 2 that used sign-up in `koya-week2`.

## 3. Run the migration

Paste all of `supabase/migrations/20261228120000_phase1_foundation.sql` and click **Run**. You should see "Success. No rows returned".

If you see an error instead, nothing was applied: the whole file is one transaction (D20). Copy the error message (it contains no keys) to Claude Code.

## 4. Create the two demo users

**Authentication > Users > Add user > Create new user**. Tick **Auto Confirm User** for each one:

| Email | Becomes |
|---|---|
| `koyaops+sales@gmail.com` | salesperson |
| `koyaops+approver@gmail.com` | approver and admin |

- **Passwords:** choose demo-only passwords and keep them in your password manager. They go in the one-pager for the grader, and nowhere else (not in chat, code, Loom or screenshots).
- **Inbox:** the `+` addresses deliver to the koyaops inbox.

## 5. Set the roles

Run `supabase/seed/demo-roles.sql`. It shows two rows:
- **Jordan Ellis (salesperson test account):** `salesperson`, `is_admin` false.
- **Ada Okoye (approver test account):** `approver`, `is_admin` true.

If it says a user was not found, do step 4 first.

## 6. Verify

Run `supabase/checks/phase1-verify.sql`. The result table should show **81 rows, all OK**. Any problems are listed first, marked **CHECK THIS**. Copy those rows to Claude Code.

## 7. Check `.env.local` yourself

Claude Code never opens this file. In Supabase, go to **Project Settings > API Keys** and make sure `.env.local` has values for:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (starts with `sb_publishable_`)
- `SUPABASE_SECRET_KEY` (starts with `sb_secret_`)
- `CRON_SECRET`: a long random string you generate (not used until Phase 4). For example, run `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` in a terminal and paste the output into `.env.local` yourself.

If a name is missing or in the wrong slot, `npm run dev` prints its **name** (never the value) when the server starts.

## Later: Vercel

Before the Phase 1 deploy check, add the env vars in Vercel in two batches (see `docs/05-build-phases.md`, Phase 0), then redeploy. `CRON_SECRET` goes in the **Secret** batch, with the same value as in `.env.local`.

## Second migration: client views and link expiry (29 Dec, D26)

Run before Phase 2. Same project (`koya-week2`), same SQL Editor.

1. **Run the migration.** SQL Editor > New query. Paste all of `supabase/migrations/20261229120000_client_views_and_expiry.sql` and click **Run**. You should see "Success. No rows returned".

2. **Verify.** New query. Paste all of `supabase/checks/client-views-expiry-verify.sql` and click **Run**. You should see **18 rows, all OK**. If any row says CHECK THIS, copy that row (no keys) and send it to Claude Code.

What it adds: `expires_at`, `first_viewed_at` and `view_count` on `proposals`, four rules that keep them consistent, and `record_client_view()`, which counts a client view in one database step. Only the server can call it.

If you run the migration twice by mistake, the second run fails with "column already exists" and changes nothing.
