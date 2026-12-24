import "server-only";
import { monthlyCap } from "@core/ai";
import { supabaseService } from "@core/supabase/service";
import { runnerStatus } from "../domain/runner-status";

const FETCH_TIMEOUT_MS = 4_000;
const DAY_MS = 86_400_000;
const GITHUB_PR_LIMIT = 10;
const GITHUB_RUN_LIMIT = 5;
const VERCEL_DEPLOY_LIMIT = 3;
const AI_USAGE_SAMPLE_LIMIT = 200;
const PERCENT = 100;
const SHORT_SHA_LEN = 8;

type GithubPr = { number: number; title: string; draft: boolean; html_url: string; head?: { ref?: string } };
type GithubRun = { id: number; name: string; status: string; conclusion: string | null; head_sha: string; html_url: string };
type VercelDeployment = { uid: string; state: string; url: string; createdAt: number; meta?: { githubCommitSha?: string } };

export type StudioTelemetrySnapshot = {
  generatedAt: string;
  github: {
    configured: boolean;
    ok: boolean;
    openPrCount: number;
    openPrs: { number: number; title: string; branch: string; url: string }[];
    latestCi: { name: string; status: string; conclusion: string | null; sha: string; url: string } | null;
  };
  vercel: {
    configured: boolean;
    ok: boolean;
    latestDeploy: { id: string; state: string; url: string; sha: string; createdAt: string } | null;
  };
  supabase: {
    configured: boolean;
    ok: boolean;
    graphDrift: number;
    orphanEdges: number;
    openDlq: number;
    failedWebhooks: number;
  };
  runner: {
    ok: boolean;
    status: string;
    lastSeenAt: string | null;
    latestBuildRun: string | null;
  };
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

async function fetchJson<T>(url: string, headers: Record<string, string>): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers, signal: controller.signal, cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function readGithubTelemetry(): Promise<StudioTelemetrySnapshot["github"]> {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    return { configured: false, ok: false, openPrCount: 0, openPrs: [], latestCi: null };
  }
  const repo = process.env.GITHUB_REPO ?? "yall-technologies/horsegpt";
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" };
  const [prs, runs] = await Promise.all([
    fetchJson<GithubPr[]>(`https://api.github.com/repos/${repo}/pulls?state=open&per_page=${GITHUB_PR_LIMIT}`, headers),
    fetchJson<{ workflow_runs?: GithubRun[] }>(
      `https://api.github.com/repos/${repo}/actions/runs?branch=main&per_page=${GITHUB_RUN_LIMIT}`,
      headers,
    ),
  ]);
  const openPrs = (prs ?? []).map((pr) => ({
    number: pr.number,
    title: pr.title,
    branch: pr.head?.ref ?? "",
    url: pr.html_url,
  }));
  const firstRun = runs?.workflow_runs?.[0] ?? null;
  const latestCi = firstRun
    ? {
        name: firstRun.name,
        status: firstRun.status,
        conclusion: firstRun.conclusion,
        sha: firstRun.head_sha.slice(0, SHORT_SHA_LEN),
        url: firstRun.html_url,
      }
    : null;
  return { configured: true, ok: prs !== null || runs !== null, openPrCount: openPrs.length, openPrs, latestCi };
}

async function readVercelTelemetry(): Promise<StudioTelemetrySnapshot["vercel"]> {
  const token = process.env.VERCEL_TOKEN;
  if (!token) return { configured: false, ok: false, latestDeploy: null };
  const params = new URLSearchParams({ limit: String(VERCEL_DEPLOY_LIMIT), target: "production" });
  if (process.env.VERCEL_PROJECT_ID) params.set("projectId", process.env.VERCEL_PROJECT_ID);
  if (process.env.VERCEL_TEAM_ID) params.set("teamId", process.env.VERCEL_TEAM_ID);
  const data = await fetchJson<{ deployments?: VercelDeployment[] }>(
    `https://api.vercel.com/v6/deployments?${params.toString()}`,
    { Authorization: `Bearer ${token}` },
  );
  const dep = data?.deployments?.[0] ?? null;
  return {
    configured: true,
    ok: data !== null,
    latestDeploy: dep
      ? {
          id: dep.uid,
          state: dep.state,
          url: dep.url,
          sha: (dep.meta?.githubCommitSha ?? "").slice(0, SHORT_SHA_LEN),
          createdAt: new Date(dep.createdAt).toISOString(),
        }
      : null,
  };
}

async function readDbAndOpsTelemetry() {
  const sb = supabaseService();
  const cap = await monthlyCap().catch(() => ({ paused: false, spent: 0, cap: 0 }));
  if (!sb) {
    return {
      supabase: { configured: false, ok: false, graphDrift: 0, orphanEdges: 0, openDlq: 0, failedWebhooks: 0 },
      runner: { ok: false, status: "unconfigured", lastSeenAt: null, latestBuildRun: null },
      finance: { stripeConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET), ledgerEntries: 0, affiliateEntries: 0 },
      ai: { paused: cap.paused, monthSpentUsd: cap.spent, monthCapUsd: cap.cap, calls24h: 0, failed24h: 0, errorRatePct: 0, avgLatencyMs: 0 },
    };
  }
  const sinceIso = new Date(Date.now() - DAY_MS).toISOString();
  const [settingsPing, graphHealth, dlqCount, webhookCount, ledgerCount, affiliateCount, runnerRow, buildRunRow, usageRows] =
    await Promise.all([
      sb.from("system_settings").select("key").limit(1),
      sb.rpc("graph_health_check"),
      sb.from("event_dlq").select("dlq_uuid", { count: "exact", head: true }).eq("status", "open"),
      sb.from("webhook_events").select("id", { count: "exact", head: true }).in("status", ["failed", "dead"]),
      sb.from("ledger_entries").select("id", { count: "exact", head: true }),
      sb.from("affiliate_ledger").select("id", { count: "exact", head: true }),
      sb.from("system_settings").select("value, updated_at").eq("key", "mac_studio_runner_heartbeat").maybeSingle(),
      sb.from("builder_runs").select("status, claimed_at, finished_at").order("claimed_at", { ascending: false }).limit(1).maybeSingle(),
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
  const runnerData = runnerRow.data as { value?: unknown; updated_at?: string } | null;
  const buildData = buildRunRow.data as { status?: string; claimed_at?: string; finished_at?: string | null } | null;
  return {
    supabase: {
      configured: true,
      ok: !settingsPing.error,
      graphDrift: graphRow?.drift ?? 0,
      orphanEdges: graphRow?.orphan_edges ?? 0,
      openDlq: dlqCount.count ?? 0,
      failedWebhooks: webhookCount.count ?? 0,
    },
    runner: {
      ok: Boolean(runnerData || buildData),
      status: runnerStatus(runnerData),
      lastSeenAt: runnerData?.updated_at ?? (buildData?.finished_at ?? buildData?.claimed_at) ?? null,
      latestBuildRun: buildData?.status ?? null,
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
  const [github, vercel, ops] = await Promise.all([
    readGithubTelemetry(),
    readVercelTelemetry(),
    readDbAndOpsTelemetry(),
  ]);
  return {
    generatedAt: new Date().toISOString(),
    github,
    vercel,
    supabase: ops.supabase,
    runner: ops.runner,
    finance: ops.finance,
    ai: ops.ai,
  };
}
