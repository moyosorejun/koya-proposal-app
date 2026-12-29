# Phase 1b screenshots

Taken 29 Dec evening with headless Chrome against the production build (`next start`), and checked by Claude against `08-ui-ux.md`.

| File | What it shows |
|---|---|
| `login-1280.png` | Login at 1280px: wordmark, Funnel Display heading, Hanken body, primary button, dashed sun ring and blue rings |
| `login-375.png` | Login at 375px |
| `login-pending-375.png` | Pending state: "Signing in...", fields read-only, button disabled |
| `login-error-375.png` | Error state: red alert "Email or password is incorrect.", email kept, password cleared |

**Still to add (Mo, signed in):** `dashboard-1280.png` and `dashboard-375.png` (`/proposals`), and `ui-kit-1280.png` (`/ui-kit`, as the approver). Claude could not take signed-in screenshots: making a session without a password was refused by the permission check, which is right.
