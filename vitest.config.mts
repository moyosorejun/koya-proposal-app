import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Upper-case drive letter on Windows, to match scripts/run-tests.mjs (see the comment there).
const here = path.dirname(fileURLToPath(import.meta.url));
const root = here.replace(/^[a-z]:/, (drive) => drive.toUpperCase());

export default defineConfig({
  root,
  test: {
    environment: "node",
    include: ["**/*.test.ts", "**/*.test.tsx"],
    exclude: ["node_modules/**", ".next/**"],
  },
  resolve: {
    alias: [
      // Same "@/..." shortcut as tsconfig.json. Forward slashes, so it works on Windows too.
      { find: /^@\//, replacement: `${root.replaceAll("\\", "/")}/` },
      // "server-only" throws when imported outside Next's server build. In tests it is a no-op.
      { find: /^server-only$/, replacement: path.join(root, "test", "server-only-stub.ts") },
    ],
  },
});
