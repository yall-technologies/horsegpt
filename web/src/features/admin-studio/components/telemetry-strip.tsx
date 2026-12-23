"use client";
import { useCallback, useEffect, useState } from "react";
import type { StudioTelemetrySnapshot } from "../server/telemetry";

const TELEMETRY_POLL_MS = 15_000;
const USD_DECIMALS = 2;

export function TelemetryStrip() {
  const [data, setData] = useState<StudioTelemetrySnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/studio/telemetry", { cache: "no-store" });
      if (!res.ok) {
        setError(`Telemetry unavailable (${res.status})`);
        return;
      }
      const next = (await res.json()) as StudioTelemetrySnapshot;
      setData(next);
      setError(null);
    } catch {
      setError("Telemetry fetch failed");
    }
  }, []);

  useEffect(() => {
    const t0 = window.setTimeout(() => {
      void load();
    }, 0);
    const id = window.setInterval(() => {
      void load();
    }, TELEMETRY_POLL_MS);
    return () => {
      window.clearTimeout(t0);
      window.clearInterval(id);
    };
  }, [load]);

  if (error && !data) {
    return (
      <section aria-label="Live telemetry" className="mb-5 rounded-[16px] border border-line bg-card p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[14px] text-muted">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-12 items-center rounded-[10px] border border-line px-3 text-[14px] font-semibold text-ink"
          >
            Retry
          </button>
        </div>
      </section>
    );
  }

  if (!data) {
    return (
      <section aria-label="Live telemetry" className="mb-5 rounded-[16px] border border-line bg-card p-4">
        <p className="text-[14px] text-muted">Loading live Founder OS telemetry...</p>
      </section>
    );
  }

  const ghSummary = !data.github.configured
    ? "Token unset"
    : `${data.github.openPrCount} open PRs · ${data.github.latestCi?.conclusion ?? data.github.latestCi?.status ?? "no CI"}`;
  const vercelSummary = !data.vercel.configured
    ? "Token unset"
    : data.vercel.latestDeploy
      ? `${data.vercel.latestDeploy.state} (${data.vercel.latestDeploy.sha || "prod"})`
      : "No deploy";
  const dbSummary = data.supabase.ok
    ? `OK · Drift ${data.supabase.graphDrift} · DLQ ${data.supabase.openDlq}`
    : "Check DB";
  const aiSummary = `$${data.ai.monthSpentUsd.toFixed(USD_DECIMALS)}/$${data.ai.monthCapUsd.toFixed(USD_DECIMALS)} · ${data.ai.errorRatePct}% err`;

  return (
    <section aria-label="Live telemetry" className="mb-5 rounded-[16px] border border-line bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-semibold text-ink">Live Founder OS Telemetry</h2>
          <p className="text-[12px] text-muted">Auto-refreshes every 15s · Last check {new Date(data.generatedAt).toLocaleTimeString()}</p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-12 items-center rounded-[10px] border border-line px-3 text-[13px] font-semibold text-ink"
        >
          Refresh
        </button>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCell label="GitHub PRs & CI" value={ghSummary} />
        <MetricCell label="Vercel Prod" value={vercelSummary} />
        <MetricCell label="Supabase & Graph" value={dbSummary} />
        <MetricCell label="Mac Studio Runner" value={data.runner.status} />
        <MetricCell label="Stripe & Ledger" value={`${data.finance.stripeConfigured ? "Live" : "Unset"} · ${data.finance.ledgerEntries} rows`} />
        <MetricCell label="AI Spend & 24h Errors" value={aiSummary} />
      </div>
    </section>
  );
}

function MetricCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[12px] border border-line px-3 py-2.5">
      <p className="text-[12px] text-muted">{label}</p>
      <p className="mt-0.5 text-[14px] font-semibold text-ink">{value}</p>
    </div>
  );
}
