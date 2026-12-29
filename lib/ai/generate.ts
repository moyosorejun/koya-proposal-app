// One full-proposal generation (R2): one Claude call, plus at most one repair call
// if the answer is not the required JSON (CLAUDE.md rule 9, E12). Retries only on
// 429 / 5xx / timeouts, at most 2 (A10, E11). Every call made is returned as a record,
// so the caller can write one ai_calls row per call (hard rule 6).
//
// The Claude client is passed in, so tests use a fake and cost nothing.
import { isRetryableHttp, RetryError, withRetry } from "@/lib/retry";
import type { Intake } from "@/lib/intake";
import { estimateCost } from "./pricing";
import { buildUserMessage, REPAIR_MESSAGE, SYSTEM_PROMPT } from "./prompt";
import { generationJsonSchema, readGeneration, type GenerationOutput } from "./schema";

/** The part of the Anthropic client this file uses. */
export type MessagesClient = {
  messages: {
    create(params: Record<string, unknown>, options?: { timeout?: number; maxRetries?: number }): Promise<ClaudeReply>;
  };
};

export type ClaudeReply = {
  content: Array<{ type: string; text?: string }>;
  stop_reason: string | null;
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_read_input_tokens?: number | null;
    cache_creation_input_tokens?: number | null;
  };
};

export type CallRecord = {
  model: string;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  duration_ms: number;
  attempts: number;
  status: "success" | "error";
  error_code: string | null;
  output: string | null;
  purpose: "generate" | "repair";
};

export type GenerateResult =
  | { ok: true; output: GenerationOutput; calls: CallRecord[]; repaired: boolean }
  | { ok: false; errorCode: string; message: string; calls: CallRecord[] };

export const MAX_TOKENS = 16000; // room for adaptive thinking plus ~7 sections of JSON (CLAUDE.md rule 9)
export const CALL_TIMEOUT_MS = 90_000;

type Options = {
  client: MessagesClient;
  model: string;
  intake: Intake;
  supportingText: string;
  /** For tests: no waiting between retries. */
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
};

/** Turns an API failure into a short code and a message the salesperson can act on (R9). */
export function describeAiError(err: unknown): { code: string; message: string } {
  const inner = err instanceof RetryError ? err.lastError : err;
  const status = typeof (inner as { status?: unknown })?.status === "number" ? (inner as { status: number }).status : undefined;
  const name = inner instanceof Error ? inner.name : "";
  if (status === 401 || status === 403) {
    return { code: `http_${status}`, message: "AI service not configured, contact an admin. Nothing was charged." };
  }
  if (status === 429) return { code: "http_429", message: "The AI service is busy (rate limit). Wait a minute, then click Retry." };
  if (status && status >= 500) return { code: `http_${status}`, message: "The AI service had a temporary problem. Click Retry in a minute." };
  if (status === 400) return { code: "http_400", message: "The AI service refused the request. Check the intake for unusual content, then retry." };
  if (/timeout/i.test(name) || name === "AbortError") return { code: "timeout", message: "The AI service took too long to answer. Click Retry." };
  if (/connection/i.test(name)) return { code: "connection", message: "Could not reach the AI service. Check the connection, then click Retry." };
  return { code: "unknown", message: "The draft could not be generated. Click Retry; if it fails again, check the Health page." };
}

const textOf = (reply: ClaudeReply) =>
  reply.content
    .filter((b) => b.type === "text" && typeof b.text === "string")
    .map((b) => b.text)
    .join("");

export async function generateProposal({ client, model, intake, supportingText, sleep, now = Date.now }: Options): Promise<GenerateResult> {
  const calls: CallRecord[] = [];
  const userMessage = buildUserMessage(intake, supportingText);

  const call = async (content: string, purpose: CallRecord["purpose"]) => {
    const started = now();
    let attempts = 0;
    try {
      const { value, attempts: used } = await withRetry(
        () => {
          attempts += 1;
          return client.messages.create(
            {
              model,
              max_tokens: MAX_TOKENS,
              system: SYSTEM_PROMPT,
              messages: [{ role: "user", content }],
              output_config: { effort: "medium", format: { type: "json_schema", schema: generationJsonSchema } },
            },
            // The SDK's own retries are off: withRetry does it, so every attempt is counted and logged.
            { timeout: CALL_TIMEOUT_MS, maxRetries: 0 },
          );
        },
        { retries: 2, isRetryable: isRetryableHttp, sleep },
      );
      const text = textOf(value);
      const record: CallRecord = {
        model,
        input_tokens: value.usage.input_tokens,
        output_tokens: value.usage.output_tokens,
        cost_usd: estimateCost(model, value.usage),
        duration_ms: Math.max(0, now() - started),
        attempts: used,
        status: "success",
        error_code: null,
        output: text,
        purpose,
      };
      calls.push(record);
      return { ok: true as const, reply: value, text, record };
    } catch (err) {
      const { code, message } = describeAiError(err);
      calls.push({
        model,
        input_tokens: 0,
        output_tokens: 0,
        cost_usd: 0,
        duration_ms: Math.max(0, now() - started),
        attempts: Math.max(1, err instanceof RetryError ? err.attempts : attempts),
        status: "error",
        error_code: code,
        output: null,
        purpose,
      });
      return { ok: false as const, code, message };
    }
  };

  const first = await call(userMessage, "generate");
  if (!first.ok) return { ok: false, errorCode: first.code, message: first.message, calls };

  if (first.reply.stop_reason === "refusal") {
    first.record.status = "error";
    first.record.error_code = "refusal";
    return { ok: false, errorCode: "refusal", message: "The AI declined to write this proposal. Check the intake and supporting material, then retry.", calls };
  }

  const read = readGeneration(first.text);
  if (read.ok) return { ok: true, output: read.value, calls, repaired: false };

  // One repair call (the only allowed extra call, D13). The bad answer goes back as quoted data
  // in a new single-turn request, so no earlier assistant turn has to be replayed.
  first.record.status = "error";
  first.record.error_code = first.reply.stop_reason === "max_tokens" ? "max_tokens" : "malformed_json";
  const repairContent = `${userMessage}\n\nA previous attempt produced this answer, which was not valid JSON in the required shape (${read.problem}):\n<previous_answer>\n${first.text.slice(0, 30000)}\n</previous_answer>\n\n${REPAIR_MESSAGE}`;
  const second = await call(repairContent, "repair");
  if (!second.ok) return { ok: false, errorCode: second.code, message: second.message, calls };

  const reread = readGeneration(second.text);
  if (reread.ok) return { ok: true, output: reread.value, calls, repaired: true };

  second.record.status = "error";
  second.record.error_code = "malformed_json";
  return {
    ok: false,
    errorCode: "malformed_json",
    message: "The AI answer could not be read, even after one repair attempt. Click Retry to generate again.",
    calls,
  };
}
