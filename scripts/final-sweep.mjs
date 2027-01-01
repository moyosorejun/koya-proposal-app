// Final sweep before submission (07-deliverables "Final sweep"): lists every placeholder still left in
// the deliverables and the test plan. Run with `npm run sweep`. Exit code 1 while anything is left.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const FILES = ["docs/06-test-plan.md", ...readdirSync("docs/deliverables").filter((f) => f.endsWith(".md")).map((f) => join("docs/deliverables", f))];
const PATTERNS = [
  [/<Mo fills[^>]*>/g, "Mo fills this in"],
  [/<add link[^>]*>/g, "a link to add"],
  [/<evidence folder link>|<total>/g, "a value to add"],
  [/\bTODO\b/g, "TODO"],
  [/localhost/g, "a localhost link"],
  // A screenshot ID is fine once it carries its page in the evidence PDF (p.12 `ss_...`).
  [/(?<!p\.\d{1,2} `)\bss_[a-z0-9]{6,}\b/g, "a screenshot ID without its evidence PDF page"],
];

let left = 0;
for (const file of FILES) {
  if (file.endsWith("final-test-run.md") || file.endsWith("edge-case-run.md")) continue; // prompts, not deliverables
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const [re, what] of PATTERNS) {
      for (const m of line.matchAll(re)) {
        left++;
        console.log(`${file}:${i + 1}  ${what}: ${m[0]}`);
      }
    }
  });
}
console.log(left ? `\n${left} item(s) left to fill before submission.` : "Nothing left to fill. Now open every link in a private window.");
process.exit(left ? 1 : 0);
