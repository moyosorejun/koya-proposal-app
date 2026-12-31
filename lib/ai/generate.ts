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
  purpose: "generate" | "regenerate" | "fill" | "repair";
};

export type GenerateResult =
  | { ok: true; output: GenerationOutput; calls: CallRecord[]; repaired: boolean }
  | { ok: false; errorCode: string; message: string; calls: CallRecord[] };

export const MAX_TOKENS = 16000; // room for adaptive thinking plus ~7 sections of JSON (CLAUDE.md rule 9)
export const CALL_TIMEOUT_MS = 90_000;
/** The whole job (all tries plus a repair) must end well inside Vercel Hobby's 300 s limit, or the
 *  server is killed mid-call and the proposal is left in "generating" (Phase 4a finding, D56). */
export const AI_BUDGET_MS = 240_000;
/** A repair call is only started with at least this much of the budget left. */
export const REPAIR_MIN_MS = 60_000;

/** Raised instead of starting a call that could not finish inside the budget. */
export class BudgetExceeded extends Error {
  constructor() {
    super("The time budget for this AI job ran out.");
    this.name = "BudgetExceeded";
  }
}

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
  if (inner instanceof BudgetExceeded) return { code: "budget", message: "The AI service was too slow to finish in time, so this was stopped. Nothing was saved. Click Retry." };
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

type StructuredOptions<T> = {
  client: MessagesClient;
  model: string;
  system: string;
  userMessage: string;
  jsonSchema: unknown;
  read: (text: string) => { ok: true; value: T } | { ok: false; problem: string };
  repairMessage: string;
  purpose: Exclude<CallRecord["purpose"], "repair">;
  maxTokens: number;
  effort: "low" | "medium" | "high";
  refusalMessage: string;
  unreadableMessage: string;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  /** Total time for all tries and the repair. Default AI_BUDGET_MS. */
  budgetMs?: number;
};

export type StructuredResult<T> =
  | { ok: true; output: T; calls: CallRecord[]; repaired: boolean }
  | { ok: false; errorCode: string; message: string; calls: CallRecord[] };

/**
 * One Claude call that must answer in a JSON shape, plus at most one repair call when the answer
 * cannot be read (the only allowed extra call, CLAUDE.md rule 9, D13). Shared by the full draft,
 * a section revision and "Fill from document", so all three follow the same retry and logging rules.
 */
export async function runStructured<T>(o: StructuredOptions<T>): Promise<StructuredResult<T>> {
  const { client, model, sleep, now = Date.now } = o;
  const calls: CallRecord[] = [];
  const deadlineAt = now() + (o.budgetMs ?? AI_BUDGET_MS);

  const call = async (content: string, purpose: CallRecord["purpose"]) => {
    const started = now();
    let attempts = 0;
    try {
      const { value, attempts: used } = await withRetry(
        () => {
          // Each try gets the normal limit or whatever is left of the budget, whichever is shorter.
          // A try the budget stops is not counted: ai_calls.attempts is the calls that reached Claude.
          const left = deadlineAt - now();
          if (left < 5_000) throw new BudgetExceeded();
          attempts += 1;
          return client.messages.create(
            {
              model,
              max_tokens: o.maxTokens,
              system: o.system,
              messages: [{ role: "user", content }],
              output_config: { effort: o.effort, format: { type: "json_schema", schema: o.jsonSchema } },
            },
            // The SDK's own retries are off: withRetry does it, so every attempt is counted and logged.
            { timeout: Math.min(CALL_TIMEOUT_MS, left), maxRetries: 0 },
          );
        },
        { retries: 2, isRetryable: isRetryableHttp, sleep, now, deadlineAt },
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
        // Counted here, not by withRetry, so a try the budget stopped before it reached Claude is left out.
        attempts: Math.max(1, attempts),
        status: "error",
        error_code: code,
        output: null,
        purpose,
      });
      return { ok: false as const, code, message };
    }
  };

  const first = await call(o.userMessage, o.purpose);
  if (!first.ok) return { ok: false, errorCode: first.code, message: first.message, calls };

  if (first.reply.stop_reason === "refusal") {
    first.record.status = "error";
    first.record.error_code = "refusal";
    return { ok: false, errorCode: "refusal", message: o.refusalMessage, calls };
  }

  const read = o.read(first.text);
  if (read.ok) return { ok: true, output: read.value, calls, repaired: false };

  first.record.status = "error";
  first.record.error_code = first.reply.stop_reason === "max_tokens" ? "max_tokens" : "malformed_json";
  // A reply cut off by max_tokens would be cut off again by a repair with the same cap: no second call.
  if (first.reply.stop_reason === "max_tokens") {
    return { ok: false, errorCode: "max_tokens", message: "The AI answer was too long and was cut off. Shorten the intake or notes, then click Retry.", calls };
  }
  // Not enough time left for a repair to finish inside the budget: stop cleanly instead.
  if (deadlineAt - now() < REPAIR_MIN_MS) {
    return { ok: false, errorCode: "budget", message: o.unreadableMessage, calls };
  }
  // The bad answer goes back as quoted data in a new single-turn request, so no earlier assistant
  // turn has to be replayed.
  const repairContent = `${o.userMessage}

A previous attempt produced this answer, which was not valid JSON in the required shape (${read.problem}):
<previous_answer>
${first.text.slice(0, 30000)}
</previous_answer>

${o.repairMessage}`;
  const second = await call(repairContent, "repair");
  if (!second.ok) return { ok: false, errorCode: second.code, message: second.message, calls };

  const reread = o.read(second.text);
  if (reread.ok) return { ok: true, output: reread.value, calls, repaired: true };

  second.record.status = "error";
  second.record.error_code = "malformed_json";
  return { ok: false, errorCode: "malformed_json", message: o.unreadableMessage, calls };
}

export async function generateProposal({ client, model, intake, supportingText, sleep, now }: Options): Promise<GenerateResult> {
  return runStructured({
    client,
    model,
    system: SYSTEM_PROMPT,
    userMessage: buildUserMessage(intake, supportingText),
    jsonSchema: generationJsonSchema,
    read: readGeneration,
    repairMessage: REPAIR_MESSAGE,
    purpose: "generate",
    maxTokens: MAX_TOKENS,
    effort: "medium",
    refusalMessage: "The AI declined to write this proposal. Check the intake and supporting material, then retry.",
    unreadableMessage: "The AI answer could not be read, even after one repair attempt. Click Retry to generate again.",
    sleep,
    now,
  });
}
