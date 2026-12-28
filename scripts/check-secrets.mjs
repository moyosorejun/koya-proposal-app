// Secret scanner (Week 2 feedback: a key ended up in a node header).
// Scans every file git tracks or would add (ignored files such as .env.local are skipped by git).
// Prints only the file, line number and the kind of key found, NEVER the matching text.
// Run before every commit: npm run check:secrets
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const PATTERNS = [
  { kind: "Supabase secret key", re: /sb_secret_[A-Za-z0-9_-]{10,}/ },
  { kind: "Anthropic API key", re: /sk-ant-[A-Za-z0-9_-]{10,}/ },
  { kind: "JWT (e.g. legacy Supabase service_role key)", re: /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  { kind: "Private key block", re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  {
    kind: "Secret env variable with a value",
    // A value right after "=". "NAME=" alone, or "NAME=   # comment" (as in the docs), is fine.
    re: /\b(SUPABASE_SECRET_KEY|ANTHROPIC_API_KEY|GMAIL_APP_PASSWORD|CRON_SECRET)[ \t]*=[ \t]*[^\s`'"#]+/,
  },
];

// Lock files are generated and full of hashes; images and fonts are binary.
const SKIP = [/^package-lock\.json$/, /\.(png|jpe?g|gif|ico|webp|woff2?|ttf|pdf)$/i];

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" })
  .split("\n")
  .map((f) => f.trim())
  .filter((f) => f && !SKIP.some((re) => re.test(f)));

const hits = [];
for (const file of files) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue; // deleted but still listed, or unreadable
  }
  text.split(/\r?\n/).forEach((line, i) => {
    for (const { kind, re } of PATTERNS) {
      if (re.test(line)) hits.push(`${file}:${i + 1}  ${kind}`);
    }
  });
}

if (hits.length) {
  console.error(`check:secrets FAILED. Possible secrets found (text not shown):\n  ${hits.join("\n  ")}`);
  console.error("Move the value to .env.local / Vercel, then run this again.");
  process.exit(1);
}
console.log(`check:secrets OK (${files.length} files scanned, no key patterns found).`);
