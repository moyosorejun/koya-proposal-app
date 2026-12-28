# Fix log

Honest record of what broke and what I learned. Only write an entry after the fix is confirmed.

| Date | Symptom | Cause | Fix | What I learned |
|---|---|---|---|---|
| 28 Dec | `claude` not recognised after install | Install folder not on PATH | Added `%USERPROFILE%\.local\bin` to the User PATH | Check PATH first when a CLI "isn't recognised" |
| 28 Dec | Supabase would not let me create a new project | Free plan allows 2 active projects | Reused the existing `koya-week2` project | Check plan limits before planning infrastructure |
| 28 Dec | `npm test` failed on every test file, even a one-line `1 + 1` test, with "Vitest failed to find the current suite" (Vitest 4) or "Cannot read properties of undefined (reading 'config')" (Vitest 5) | On Windows, Git Bash and VS Code start Node in `c:\dev\...` (lower-case drive letter). Vitest loaded itself under `c:\` and the test files under `C:\`, so there were two copies of Vitest that could not see each other. It passed in PowerShell only because PowerShell had switched to `C:` | `npm test` now runs `scripts/run-tests.mjs`, which starts Vitest from the upper-case path; `vitest.config.mts` uses the same path. Checked from Git Bash and PowerShell, Vitest 5.1.2, and a failing test still exits with code 1 | When a tool fails even on a trivial test, the problem is the setup, not the code. Changing one thing at a time (version, config, shell) found the cause instead of guessing. Downgrading Vitest looked like a fix but was not |
| 28 Dec | Installing Vitest 5 failed with a peer dependency conflict on `@types/node` | The Next starter pins `@types/node` 20; Vitest 5 needs 22 or later | Moved `@types/node` to `^24` (the Node LTS line Vercel deploys on) instead of forcing the install with `--legacy-peer-deps` | Read the conflict report before reaching for `--force`: it names exactly which version is needed |
