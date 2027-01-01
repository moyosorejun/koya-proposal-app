// Launcher for scripts/compare-models.ts: loads it through jiti with the app's "@/" path alias.
// Run with: npm run compare-models (Node reads the key from .env.local; it is never printed).
import { createJiti } from "jiti";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { "@": root.replace(/[\\/]$/, "") } });
await jiti.import("./compare-models.ts");
