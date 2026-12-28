// Runs once when the server starts. Logs any missing or invalid env variables by NAME only,
// so a missing key shows up in the terminal or Vercel logs straight away (A17).
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { checkAllEnv } = await import("./lib/env");
  const { missing, invalid } = checkAllEnv();
  if (missing.length === 0 && invalid.length === 0) {
    console.info("[env] All environment variables are set.");
    return;
  }
  if (missing.length) console.error(`[env] Missing: ${missing.join(", ")}. Add them to .env.local (locally) or Vercel.`);
  if (invalid.length) console.error(`[env] Invalid format: ${invalid.join(", ")}. Check the value in .env.local or Vercel.`);
}
