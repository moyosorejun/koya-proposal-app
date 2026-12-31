// Retry helper used for every external call: Claude, Supabase writes, SMTP, PDF.
// Rules (CLAUDE.md hard rule 9, A10, A19):
// - retry only errors that can succeed on a second try (429, 5xx, timeouts, dropped connections)
// - at most 2 retries by default, with exponential backoff plus jitter
// - always report how many attempts were made, so it can be logged

export type RetryOptions = {
  /** Extra attempts after the first one. Default 2 (so 3 attempts in total). */
  retries?: number;
  /** Decides whether an error is worth retrying. Default: isRetryableHttp. */
  isRetryable?: (err: unknown) => boolean;
  /** Delay before the first retry, in ms. Doubles each time. Default 500. */
  baseDelayMs?: number;
  /** Upper limit for one delay, in ms. Default 8000. */
  maxDelayMs?: number;
  /** Called after each failed attempt that will be retried (for logging). */
  onAttempt?: (info: { attempt: number; error: unknown; delayMs: number }) => void;
  /** Replaceable for tests. */
  sleep?: (ms: number) => Promise<void>;
  /** Replaceable for tests. Returns a number in [0, 1). */
  random?: () => number;
  /** A time budget (Date.now() value): no retry starts if its wait would end after it (Phase 4a, D56). */
  deadlineAt?: number;
  /** Replaceable for tests. */
  now?: () => number;
};

export type RetryResult<T> = { value: T; attempts: number };

/** Thrown when every attempt failed, or the error was not retryable. */
export class RetryError extends Error {
  readonly attempts: number;
  readonly lastError: unknown;
  readonly retryable: boolean;

  constructor(attempts: number, lastError: unknown, retryable: boolean) {
    const reason = lastError instanceof Error ? lastError.message : String(lastError);
    super(
      retryable
        ? `Failed after ${attempts} attempts: ${reason}`
        : `Failed with an error that cannot be retried: ${reason}`,
    );
    this.name = "RetryError";
    this.attempts = attempts;
    this.lastError = lastError;
    this.retryable = retryable;
  }
}

const RETRYABLE_CODES = new Set([
  "ETIMEDOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "EPIPE",
  "EAI_AGAIN",
  "ESOCKET",
  "ECONNECTION",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_SOCKET",
]);

function readNumber(obj: Record<string, unknown>, key: string): number | undefined {
  const v = obj[key];
  return typeof v === "number" ? v : undefined;
}

/** True for 429, any 5xx (including Anthropic's 529 "overloaded"), timeouts and dropped connections. */
export function isRetryableHttp(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as Record<string, unknown>;

  // SMTP reply codes work the other way round from HTTP:
  // 4xx = temporary (try again later), 5xx = permanent (e.g. 535 bad login), so never retry 5xx.
  const smtpCode = readNumber(e, "responseCode");
  if (smtpCode !== undefined) {
    return smtpCode >= 400 && smtpCode <= 499;
  }

  const status = readNumber(e, "status") ?? readNumber(e, "statusCode");
  if (status !== undefined) {
    // 0 means no answer came back at all (network drop, DNS, the service is down): worth another try.
    if (status === 0) return true;
    if (status === 408 || status === 429) return true;
    if (status >= 500 && status <= 599) return true;
    return false;
  }

  const code = typeof e.code === "string" ? e.code : undefined;
  if (code && RETRYABLE_CODES.has(code)) return true;

  const name = typeof e.name === "string" ? e.name : "";
  if (name === "AbortError" || name === "TimeoutError" || name.includes("Timeout")) return true;
  if (name === "APIConnectionError" || name === "APIConnectionTimeoutError") return true;

  return false;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Delay for a given retry number (1 = first retry): base * 2^(n-1), capped, with up to 50% jitter. */
export function backoffDelay(
  retryNumber: number,
  baseDelayMs: number,
  maxDelayMs: number,
  random: () => number = Math.random,
): number {
  const exp = Math.min(baseDelayMs * 2 ** (retryNumber - 1), maxDelayMs);
  const jitter = exp * 0.5 * random();
  return Math.round(exp + jitter);
}

export async function withRetry<T>(
  fn: (attempt: number) => Promise<T>,
  options: RetryOptions = {},
): Promise<RetryResult<T>> {
  const {
    retries = 2,
    isRetryable = isRetryableHttp,
    baseDelayMs = 500,
    maxDelayMs = 8000,
    onAttempt,
    sleep = defaultSleep,
    random = Math.random,
    deadlineAt,
    now = Date.now,
  } = options;

  const maxAttempts = retries + 1;
  for (let attempt = 1; ; attempt++) {
    try {
      const value = await fn(attempt);
      return { value, attempts: attempt };
    } catch (error) {
      const retryable = isRetryable(error);
      if (!retryable || attempt >= maxAttempts) {
        throw new RetryError(attempt, error, retryable);
      }
      const delayMs = backoffDelay(attempt, baseDelayMs, maxDelayMs, random);
      // Out of time: stop now with the real error, rather than be cut off mid-wait by the platform.
      if (deadlineAt !== undefined && now() + delayMs >= deadlineAt) {
        throw new RetryError(attempt, error, retryable);
      }
      onAttempt?.({ attempt, error, delayMs });
      await sleep(delayMs);
    }
  }
}
