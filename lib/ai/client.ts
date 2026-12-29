// The real Claude client (server only: the key never reaches the browser, CLAUDE.md rule 2).
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { aiEnv } from "@/lib/env";
import type { MessagesClient } from "./generate";
import { DEFAULT_MODEL } from "./pricing";

/** Throws EnvError (names only, never values) if ANTHROPIC_API_KEY is missing. */
export function makeClaude(): { client: MessagesClient; model: string } {
  const env = aiEnv();
  // maxRetries 0: lib/retry.ts does the retrying, so every attempt is counted in ai_calls.
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 0 });
  return { client: client as unknown as MessagesClient, model: env.ANTHROPIC_MODEL || DEFAULT_MODEL };
}
