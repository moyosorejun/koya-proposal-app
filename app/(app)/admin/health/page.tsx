import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { RefreshButton } from "@/components/ui/refresh-button";
import { SkeletonRows } from "@/components/ui/skeleton";
import { requireAdmin } from "@/lib/auth";
import {
  checkAuth,
  checkClaudeConfig,
  checkConfig,
  checkDatabase,
  checkHeartbeat,
  checkSmtp,
  checkStuck,
  loggingFailures,
  recentErrors,
  wrongPasswordCount,
  type Check,
  type CheckState,
} from "@/lib/health";
import { createAdminClient } from "@/lib/supabase/admin";
import { BUDGET_USD, loadUsage, usd } from "@/lib/usage";
import { armedFlags, TEST_KINDS, TEST_KIND_LABELS, TEST_KIND_NOTES, type ArmedFlag } from "@/lib/test-mode";
import { viewerTimeZone } from "@/lib/time-zone-server";
import { ClaudeCheckButton, RunCheckButton, TestModeSwitch } from "./health-controls";

export const metadata: Metadata = { title: "Health | Koya Proposals" };

// A15 / E13 / E35: one card per source the app depends on, each checked on its own with a 5-second
// limit, so one dead source never hides the rest. Admins only. TEST MODE (A22) is switched here.
export default function HealthPage() {
  return (
    <main className="mx-auto w-full max-w-[980px] px-5 pt-7 pb-20 sm:px-10 sm:pt-9">
      <h1 className="font-serif text-[34px] leading-[1.1] font-medium tracking-[-0.015em] text-ink">Health</h1>
      <p className="mt-2 mb-7 max-w-2xl text-soft">
        Every service the app depends on, checked live when this page opens. Each check stops after 5 seconds, so a dead service shows as down instead of stalling the page.
      </p>
      <Suspense fallback={<SkeletonRows rows={6} label="Checking each service" />}>
        <Checks />
      </Suspense>
    </main>
  );
}

const STATE_CHIP: Record<CheckState, { tone: "success" | "attention" | "bad"; label: string }> = {
  ok: { tone: "success", label: "Working" },
  warn: { tone: "attention", label: "Needs a look" },
  down: { tone: "bad", label: "Down" },
};

const RANK: Record<CheckState, number> = { ok: 0, warn: 1, down: 2 };

function SourceCard({ title, check, children }: { title: string; check: Check; children?: React.ReactNode }) {
  const chip = STATE_CHIP[check.state];
  return (
    <Card title={title} action={<Chip tone={chip.tone}>{chip.label}</Chip>} className="flex flex-col">
      <p className="text-[14px] text-ink">{check.summary}</p>
      {check.detail && <p className="mt-1 text-[13px] break-words text-faint">{check.detail}</p>}
      {typeof check.ms === "number" && <p className="mt-1 text-[12px] text-faint">Answered in {check.ms} ms</p>}
      {children && <div className="mt-4">{children}</div>}
    </Card>
  );
}

async function Checks() {
  await requireAdmin();
  const timeZone = await viewerTimeZone();
  let db: ReturnType<typeof createAdminClient> | null = null;
  try {
    db = createAdminClient();
  } catch {
    db = null;
  }
  const noDb: Check = { state: "down", summary: "The server is missing its database settings (names under Settings)." };

  const [database, auth, smtp, heartbeat, stuck, errors, logFails, wrongPasswords, flags, usage] = await Promise.all([
    db ? checkDatabase(db) : noDb,
    checkAuth(),
    checkSmtp(),
    db ? checkHeartbeat(db) : noDb,
    db ? checkStuck(db) : noDb,
    db ? recentErrors(db) : ({ ok: false } as const),
    db ? loggingFailures(db) : ({ ok: false } as const),
    db ? wrongPasswordCount(db) : null,
    db ? armedFlags(db).catch(() => null) : null,
    db ? loadUsage(db).catch((err: unknown) => ({ ok: false as const, error: String(err) })) : ({ ok: false as const, error: "no database" }),
  ]);
  const claude = checkClaudeConfig();
  const config = checkConfig();
  const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone });
  const armedByKind = new Map((flags ?? []).map((f: ArmedFlag) => [f.failure_kind, f]));
  const last = "last" in heartbeat ? heartbeat.last : undefined;
  const lastCron = "lastCron" in heartbeat ? heartbeat.lastCron : undefined;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-5 md:grid-cols-2">
        <SourceCard title="Database" check={database} />
        <SourceCard title="Sign-in service" check={auth} />
        <SourceCard title="Claude" check={claude}>
          <ClaudeCheckButton />
        </SourceCard>
        <SourceCard title="Email (Gmail)" check={smtp} />
        <SourceCard title="Settings" check={config}>
          {(config.missing.length > 0 || config.invalid.length > 0) && (
            <ul className="text-[13px] text-soft">
              {config.missing.map((n) => (
                <li key={n}>
                  <code className="font-mono text-ink">{n}</code> is missing
                </li>
              ))}
              {config.invalid.map((n) => (
                <li key={n}>
                  <code className="font-mono text-ink">{n}</code> is not valid
                </li>
              ))}
            </ul>
          )}
          <p className="text-[13px] text-soft">
            Test inbox: {config.testInbox ? <strong className="text-ink">on, every client email goes to {config.testInbox}</strong> : "off, emails go to the address on each proposal"}.
          </p>
        </SourceCard>
        <SourceCard title="Stuck check" check={RANK[stuck.state] > RANK[heartbeat.state] ? stuck : heartbeat}>
          <dl className="mb-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
            <dt className="text-faint">Last run</dt>
            <dd className="text-ink">{last ? `${when(last.ran_at)} (${last.source === "cron" ? "daily job" : "by hand"}), ${last.stuck_found} found, ${last.stuck_fixed} repaired` : "never"}</dd>
            <dt className="text-faint">Daily job</dt>
            <dd className="text-ink">{lastCron ? when(lastCron.ran_at) : "has not run yet"}</dd>
            <dt className="text-faint">Stuck now</dt>
            <dd className="text-ink">{"count" in stuck && typeof stuck.count === "number" ? stuck.count : "unknown"}</dd>
          </dl>
          <RunCheckButton />
        </SourceCard>
      </div>

      <Card title="TEST MODE" action={flags && flags.length > 0 ? <Chip tone="bad">{flags.length} armed</Chip> : <Chip tone="neutral">Off</Chip>}>
        <p className="mb-2 max-w-2xl text-[14px] text-soft">
          Forces one failure so the failure path can be shown live (PRD test 7). Each switch fires once, then turns itself off; it also ends after 15 minutes. Everyone sees a red banner while one is armed, and arming, use and cancelling are logged.
        </p>
        {flags === null ? (
          <Alert title="The switches could not be read." action={<RefreshButton />}>
            The database may be unreachable. Nothing is armed from this page until it can be read.
          </Alert>
        ) : (
          <ul>
            {TEST_KINDS.map((kind) => (
              <TestModeSwitch
                key={kind}
                kind={kind}
                title={TEST_KIND_LABELS[kind].title}
                note={TEST_KIND_NOTES[kind]}
                expiresAt={armedByKind.get(kind)?.expires_at ?? null}
                otherArmed={flags.length > 0 && !armedByKind.has(kind)}
              />
            ))}
          </ul>
        )}
      </Card>

      {/* A11: what Claude has cost, against the program's hard cap. Read from ai_calls only. */}
      <Card title="Claude usage">
        {!usage.ok ? (
          <Alert title="Usage could not be read." action={<RefreshButton />}>
            Try again in a minute.
          </Alert>
        ) : (
          <div className="flex flex-col gap-4 text-[14px]">
            <div>
              <p className="text-ink">
                <b className="text-[20px] font-bold">{usd(usage.summary.spend)}</b> of the ${BUDGET_USD} cap used ({(usage.summary.budgetUsed * 100).toFixed(2)}%)
              </p>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-draft" role="img" aria-label={`${(usage.summary.budgetUsed * 100).toFixed(2)}% of the budget used`}>
                <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, Math.max(0.5, usage.summary.budgetUsed * 100))}%` }} />
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
              <div>
                <dt className="text-[13px] text-soft">Calls</dt>
                <dd className="font-semibold text-ink">
                  {usage.summary.calls} ({usage.summary.succeeded} worked)
                </dd>
              </div>
              <div>
                <dt className="text-[13px] text-soft">Average per proposal (Fill included)</dt>
                <dd className="font-semibold text-ink">{usage.summary.avgPerProposal === null ? "None yet" : usd(usage.summary.avgPerProposal)}</dd>
              </div>
              <div>
                <dt className="text-[13px] text-soft">Average draft time</dt>
                <dd className="font-semibold text-ink">{usage.summary.avgGenerateMs === null ? "None yet" : `${(usage.summary.avgGenerateMs / 1000).toFixed(1)} s`}</dd>
              </div>
              <div>
                <dt className="text-[13px] text-soft">Tokens in / out</dt>
                <dd className="font-semibold text-ink">
                  {usage.summary.inputTokens.toLocaleString("en-GB")} / {usage.summary.outputTokens.toLocaleString("en-GB")}
                </dd>
              </div>
            </dl>
            {usage.summary.byPurpose.length > 0 && (
              <p className="text-soft">
                By step:{" "}
                {usage.summary.byPurpose.map((b, i) => (
                  <span key={b.purpose}>
                    {i > 0 && " · "}
                    <b className="font-semibold text-ink">{b.purpose}</b> {b.calls} {b.calls === 1 ? "call" : "calls"}, {usd(b.spend)}
                  </span>
                ))}
                {usage.summary.slowest && ` · slowest call ${(usage.summary.slowest.ms / 1000).toFixed(1)} s (${usage.summary.slowest.purpose})`}
              </p>
            )}
            {usage.summary.latest.length > 0 && (
              <ul className="flex flex-col">
                {usage.summary.latest.map((c, i) => (
                  <li key={i} className="flex flex-wrap gap-x-2 border-b border-line py-1.5 text-[13px] last:border-b-0">
                    <span className="text-faint">{when(c.created_at)}</span>
                    <b className={c.status === "success" ? "font-semibold text-ink" : "font-semibold text-bad-ink"}>{c.purpose}</b>
                    <span className="text-soft">
                      {c.model} · {c.input_tokens.toLocaleString("en-GB")} in, {c.output_tokens.toLocaleString("en-GB")} out · {usd(Number(c.cost_usd) || 0)} · {(c.duration_ms / 1000).toFixed(1)} s
                      {c.status !== "success" ? " · failed" : ""}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>

      <Card title="Last 10 errors">
        {wrongPasswords !== null && (
          <p className="mb-2 text-[13px] text-soft">
            Not listed: {wrongPasswords} {wrongPasswords === 1 ? "sign-in" : "sign-ins"} with a wrong email or password in the last 24 hours.
          </p>
        )}
        {!errors.ok ? (
          <Alert title="The error log could not be read." action={<RefreshButton />}>
            Try again in a minute.
          </Alert>
        ) : errors.rows.length === 0 ? (
          <p className="text-[14px] text-soft">No errors logged.</p>
        ) : (
          <ul className="flex flex-col">
            {errors.rows.map((e) => (
              <li key={e.id} className="border-b border-line py-2.5 last:border-b-0">
                <p className="text-[13px] text-faint">
                  {when(e.created_at)} · <code className="font-mono">{e.type}</code>
                  {e.proposal_id && (
                    <>
                      {" · "}
                      <Link href={`/proposals/${e.proposal_id}`} className="font-medium text-primary underline underline-offset-2">
                        Open proposal
                      </Link>
                    </>
                  )}
                </p>
                <p className="text-[14px] text-ink">{e.message}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Failures to write the Activity log cannot be in the list above (writing it is what failed). */}
      {logFails.ok && logFails.rows.length > 0 && (
        <Card title="Activity log could not be written">
          <p className="mb-2 text-[14px] text-soft">The step itself ran, but its Activity entry was lost. The latest reason is kept on each proposal.</p>
          <ul className="flex flex-col">
            {logFails.rows.map((r) => (
              <li key={r.id} className="border-b border-line py-2.5 last:border-b-0">
                <p className="text-[13px] text-faint">
                  {when(r.updated_at)} · {r.company_name} ·{" "}
                  <Link href={`/proposals/${r.id}`} className="font-medium text-primary underline underline-offset-2">
                    Open proposal
                  </Link>
                </p>
                <p className="text-[14px] text-ink">{r.last_logging_error}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
