import "server-only";
import { monthlyCap } from "@core/ai";
import type { CiState, RunnerJob } from "@core/observability/commandCenterSnapshot";
import { readLiveSystems } from "@core/observability/live-systems";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { failedCount } from "../domain/failed-count";
import { listFailedNotices } from "./read-graph";

const DAY_MS = 86_400_000;
const PERCENT = 100;

/** A number is null when its source didn't answer. The screen then says "Not known", never zero. */
export type StudioTelemetrySnapshot = {
  generatedAt: string;
  github: { ok: boolean; readAtIso: string | null; openPrCount: number; checks: CiState[] };
  website: { build: CiState; onNewest: boolean | null };
  runner: { lastJob: RunnerJob | null; known: boolean };
  database: { ok: boolean; openDlq: number | null };
  finance: { stripeConfigured: boolean; ledgerEntries: number | null };
  ai: { monthSpentUsd: number | null; monthCapUsd: number | null; failedPct: number | null };
};

/** The same reading as the Live Numbers page. */
async function readCodeAndSite(): Promise<Pick<StudioTelemetrySnapshot, "github" | "website" | "runner">> {
  const { repo, runner } = await readLiveSystems();
  return {
    github: { ok: repo.status === "live", readAtIso: repo.readAtIso, openPrCount: repo.openPrCount, checks: repo.openPrs.map((p) => p.ciStatus) },
    website: { build: repo.siteBuild, onNewest: repo.siteCommitSha && repo.latestCommitSha ? repo.siteCommitSha === repo.latestCommitSha : null },
    runner: { lastJob: runner.jobs[0] ?? null, known: runner.known },
  };
}

type Counted = { count: number | null; error: unknown };
const counted = ({ count, error }: Counted): number | null => (error ? null : count);

async function readDatabase(): Promise<Pick<StudioTelemetrySnapshot, "database" | "finance" | "ai">> {
  const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY || process.env.STRIPE_WEBHOOK_SECRET);
  const admin = await supabaseServer(); // failed jobs and money records open to a signed-in admin, never to the site itself
  const sb = supabaseService();
  if (!sb) return { database: { ok: false, openDlq: null }, finance: { stripeConfigured, ledgerEntries: null }, ai: { monthSpentUsd: null, monthCapUsd: null, failedPct: null } };
  const head = { count: "exact" as const, head: true };
  const since = new Date(Date.now() - DAY_MS).toISOString();
  const [ping, dlq, notices, ledger, calls, failed, spent, cap] = await Promise.all([
    sb.from("system_settings").select("key").limit(1),
    admin.from("event_dlq").select("dlq_uuid", head).eq("status", "open"),
    listFailedNotices(),
    admin.from("ledger_entries").select("id", head),
    sb.from("ai_usage").select("id", head).gte("created_at", since),
    sb.from("ai_usage").select("id", head).gte("created_at", since).eq("outcome", "failed"),
    sb.rpc("svc_ai_month_cost"),
    monthlyCap().catch(() => null),
  ]);
  const all = counted(calls), bad = counted(failed);
  return {
    database: { ok: !ping.error, openDlq: failedCount(counted(dlq), notices.state === "ok" ? notices.rows.length : null) },
    finance: { stripeConfigured, ledgerEntries: counted(ledger) },
    ai: {
      monthSpentUsd: spent.error ? null : Number(spent.data ?? 0),
      monthCapUsd: ping.error || !cap ? null : cap.cap, // without its setting this would be the built-in limit, not the saved one,
      failedPct: all === null || bad === null ? null : all === 0 ? 0 : Math.round((bad / all) * PERCENT),
    },
  };
}

export async function readStudioTelemetry(): Promise<StudioTelemetrySnapshot> {
  const [codeAndSite, database] = await Promise.all([readCodeAndSite(), readDatabase()]);
  return { generatedAt: new Date().toISOString(), ...codeAndSite, ...database };
}
