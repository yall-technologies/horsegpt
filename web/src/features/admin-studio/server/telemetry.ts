import "server-only";
import { monthlyCap } from "@core/ai";
import type { CiState, RunnerJob } from "@core/observability/commandCenterSnapshot";
import { readRepo } from "@core/observability/read-repo";
import { readRunnerJobs } from "@core/observability/read-runner";
import { supabaseService } from "@core/supabase/service";

const DAY_MS = 86_400_000;
const AI_USAGE_SAMPLE_LIMIT = 200;
const PERCENT = 100;

export type StudioTelemetrySnapshot = {
  generatedAt: string;
  github: { ok: boolean; openPrCount: number; checks: CiState };
  website: { build: CiState; onNewest: boolean | null };
  supabase: {
    configured: boolean;
    ok: boolean;
    graphDrift: number;
    orphanEdges: number;
    openDlq: number;
    failedWebhooks: number;
  };
  runner: { lastJob: RunnerJob | null };
  finance: {
    stripeConfigured: boolean;
    ledgerEntries: number;
    affiliateEntries: number;
  };
  ai: {
    paused: boolean;
    monthSpentUsd: number;
    monthCapUsd: number;
    calls24h: number;
    failed24h: number;
    errorRatePct: number;
    avgLatencyMs: number;
  };
};

/** The same readings as the Live Numbers page, so the two can never disagree. */
async function readCodeAndSite(): Promise<Pick<StudioTelemetrySnapshot, "github" | "website" | "runner">> {
  const [repo, jobs] = await Promise.all([readRepo(), readRunnerJobs()]);
  const checks = repo.openPrs.map((p) => p.ciStatus);
  const worst = (["failing", "pending", "unknown", "passing"] as const).find((s) => checks.includes(s)) ?? "unknown";
  return {
    github: { ok: repo.status === "live", openPrCount: repo.openPrCount, checks: worst },
    website: { build: repo.siteBuild, onNewest: repo.siteCommitSha && repo.latestCommitSha ? repo.siteCommitSha === repo.latestCommitSha : null },
    runner: { lastJob: jobs?.[0] ?? null },
  };
}

async function readDbAndOpsTelemetry() {
  const sb = supabaseService();
  const cap = await monthlyCap().catch(() => ({ paused: false, spent: 0, cap: 0 }));
  if (!sb) {
    return {
      supabase: { configured: false, ok: false, graphDrift: 0, orphanEdges: 0, openDlq: 0, failedWebhooks: 0 },
      finance: { stripeConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET), ledgerEntries: 0, affiliateEntries: 0 },
      ai: { paused: cap.paused, monthSpentUsd: cap.spent, monthCapUsd: cap.cap, calls24h: 0, failed24h: 0, errorRatePct: 0, avgLatencyMs: 0 },
    };
  }
  const sinceIso = new Date(Date.now() - DAY_MS).toISOString();
  const [settingsPing, graphHealth, dlqCount, webhookCount, ledgerCount, affiliateCount, usageRows] =
    await Promise.all([
      sb.from("system_settings").select("key").limit(1),
      sb.rpc("graph_health_check"),
      sb.from("event_dlq").select("dlq_uuid", { count: "exact", head: true }).eq("status", "open"),
      sb.from("webhook_events").select("id", { count: "exact", head: true }).in("status", ["failed", "dead"]),
      sb.from("ledger_entries").select("id", { count: "exact", head: true }),
      sb.from("affiliate_ledger").select("id", { count: "exact", head: true }),
      sb.from("ai_usage").select("outcome, ms").gte("created_at", sinceIso).order("created_at", { ascending: false }).limit(AI_USAGE_SAMPLE_LIMIT),
    ]);
  const graphRow = (Array.isArray(graphHealth.data) ? graphHealth.data[0] : graphHealth.data) as
    | { drift?: number; orphan_edges?: number }
    | null;
  const rows = (usageRows.data ?? []) as { outcome?: string; ms?: number }[];
  const calls24h = rows.length;
  const failed24h = rows.filter((r) => r.outcome === "failed").length;
  const totalMs = rows.reduce((sum, r) => sum + (typeof r.ms === "number" ? r.ms : 0), 0);
  const errorRatePct = calls24h > 0 ? Math.round((failed24h / calls24h) * PERCENT) : 0;
  const avgLatencyMs = calls24h > 0 ? Math.round(totalMs / calls24h) : 0;
  return {
    supabase: {
      configured: true,
      ok: !settingsPing.error,
      graphDrift: graphRow?.drift ?? 0,
      orphanEdges: graphRow?.orphan_edges ?? 0,
      openDlq: dlqCount.count ?? 0,
      failedWebhooks: webhookCount.count ?? 0,
    },
    finance: {
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY || process.env.STRIPE_WEBHOOK_SECRET),
      ledgerEntries: ledgerCount.count ?? 0,
      affiliateEntries: affiliateCount.count ?? 0,
    },
    ai: {
      paused: cap.paused,
      monthSpentUsd: cap.spent,
      monthCapUsd: cap.cap,
      calls24h,
      failed24h,
      errorRatePct,
      avgLatencyMs,
    },
  };
}

export async function readStudioTelemetry(): Promise<StudioTelemetrySnapshot> {
  const [codeAndSite, ops] = await Promise.all([readCodeAndSite(), readDbAndOpsTelemetry()]);
  return { generatedAt: new Date().toISOString(), ...codeAndSite, ...ops };
}
