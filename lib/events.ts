// Every step writes a row to proposal_events (R8, CLAUDE.md hard rule 6).
// Writes use the secret-key client, because signed-in users can only read (D17).
//
// If logging itself fails (E34), this never throws. It retries, then reports the
// failure on the server console, notes it on the proposal (last_error) when there is
// one, and returns { logged: false } so the caller can tell the user.
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isRetryableHttp, RetryError, withRetry, type RetryOptions } from "@/lib/retry";

export type EventStatus = "success" | "error" | "info";

export type EventInput = {
  type: string; // lower_snake_case, for example "signed_in"
  status: EventStatus;
  message: string; // readable sentence shown in the timeline
  proposalId?: string | null;
  actorId?: string | null;
  detail?: Record<string, unknown>;
};

export type LogResult = { logged: true } | { logged: false; error: string };

/** The small part of the Supabase client this file uses (lets tests pass a fake). */
export type EventWriter = {
  from(table: string): {
    insert(row: Record<string, unknown>): PromiseLike<{ error: { message: string } | null; status?: number }>;
    update(values: Record<string, unknown>): {
      eq(column: string, value: string): PromiseLike<{ error: { message: string } | null }>;
    };
  };
};

export const MAX_MESSAGE = 2000;
const MAX_STRING_IN_DETAIL = 4000;
const REMOVED = "[removed]";

// Field names that may hold a secret. Compared after lower-casing and removing _ and -,
// so "api_key", "apiKey" and "API-KEY" all match. A plain "section_key" does not.
const SECRET_NAME = /(password|passwd|secret|token|authorization|cookie|apikey|privatekey|accesskey|secretkey)/;

function isSecretName(name: string): boolean {
  const normal = name.toLowerCase().replace(/[_-]/g, "");
  return normal === "key" || SECRET_NAME.test(normal);
}

/** Copies the detail with secret-looking fields replaced and very long text shortened. */
export function redactDetail(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[too deep]";
  if (typeof value === "string") {
    return value.length > MAX_STRING_IN_DETAIL ? `${value.slice(0, MAX_STRING_IN_DETAIL)}... [shortened]` : value;
  }
  if (Array.isArray(value)) return value.map((item) => redactDetail(item, depth + 1));
  if (value instanceof Error) return { name: value.name, message: value.message };
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [name, inner] of Object.entries(value)) {
      out[name] = isSecretName(name) ? REMOVED : redactDetail(inner, depth + 1);
    }
    return out;
  }
  return value;
}

function cleanMessage(message: string): string {
  const text = message.trim() || "(no message)";
  return text.length > MAX_MESSAGE ? `${text.slice(0, MAX_MESSAGE - 3)}...` : text;
}

class EventWriteError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "EventWriteError";
  }
}

// Status 0 means the request never got an answer (network), so it is worth retrying.
const isRetryable = (error: unknown) =>
  (error instanceof EventWriteError && error.status === 0) || isRetryableHttp(error);

export async function logEvent(
  input: EventInput,
  options: { client?: EventWriter; retry?: Pick<RetryOptions, "sleep" | "baseDelayMs">; forceFailure?: string } = {},
): Promise<LogResult> {
  let client: EventWriter;
  try {
    client = options.client ?? (createAdminClient() as unknown as EventWriter);
  } catch (error) {
    return reportFailure(input, error, null);
  }

  const row = {
    proposal_id: input.proposalId ?? null,
    actor_id: input.actorId ?? null,
    type: input.type,
    status: input.status,
    message: cleanMessage(input.message),
    detail: redactDetail(input.detail ?? {}),
  };

  // TEST MODE "logging" (E34, PRD test 7): this one write fails, and the real failure path below runs.
  if (options.forceFailure) return reportFailure(input, new Error(options.forceFailure), client);

  try {
    await withRetry(
      async () => {
        const { error, status } = await client.from("proposal_events").insert(row);
        if (error) throw new EventWriteError(error.message, status ?? 0);
      },
      { isRetryable, ...options.retry },
    );
    return { logged: true };
  } catch (error) {
    return reportFailure(input, error, client);
  }
}

async function reportFailure(input: EventInput, error: unknown, client: EventWriter | null): Promise<LogResult> {
  const cause = error instanceof RetryError ? error.lastError : error;
  const reason = cause instanceof Error ? cause.message : String(cause);

  console.error(`[events] Could not log event "${input.type}": ${reason}`);

  if (client && input.proposalId) {
    try {
      await client
        .from("proposals")
        // Its own column (fifth migration): last_error keeps the real reason a step failed, which the page shows.
        .update({ last_logging_error: cleanMessage(`Logging failed for "${input.type}": ${reason}`) })
        .eq("id", input.proposalId);
    } catch {
      // Already reported on the console above. Nothing more we can do here.
    }
  }

  return { logged: false, error: reason };
}
