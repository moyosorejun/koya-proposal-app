# Fix log

Honest record of what broke and what I learned. Only write an entry after the fix is confirmed.

| Date | Symptom | Cause | Fix | What I learned |
|---|---|---|---|---|
| 28 Dec | `claude` not recognised after install | Install folder not on PATH | Added `%USERPROFILE%\.local\bin` to the User PATH | Check PATH first when a CLI "isn't recognised" |
| 28 Dec | Supabase would not let me create a new project | Free plan allows 2 active projects | Reused the existing `koya-week2` project | Check plan limits before planning infrastructure |
