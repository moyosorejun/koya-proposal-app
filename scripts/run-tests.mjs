// Runs Vitest from a working folder with an upper-case drive letter.
//
// Why: on Windows, Git Bash and VS Code can start Node in "c:\dev\..." (lower case).
// Vitest then loads itself under "c:\" and the test files under "C:\", ends up with
// two copies of its own code, and every test file fails with
// "Vitest failed to find the current suite". See docs/fix-log.md (28 Dec).
//
// Usage: npm test            (same as: vitest run)
//        npm test -- --watch (extra arguments are passed through)
import { spawnSync } from "node:child_process";
import path from "node:path";

const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const vitestCli = path.join(cwd, "node_modules", "vitest", "vitest.mjs");
const args = process.argv.slice(2);
const runArgs = args.includes("--watch") ? args.filter((a) => a !== "--watch") : ["run", ...args];

const result = spawnSync(process.execPath, [vitestCli, ...runArgs], { cwd, stdio: "inherit" });
process.exit(result.status ?? 1);
