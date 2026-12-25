"use client";
import { useCallback, useEffect, useState } from "react";
import { BUILD_WORDS, JOB_WORDS } from "@core/observability/plain-words";
import { plainStatus } from "../domain/plain-status";
import type { StudioTelemetrySnapshot } from "../server/telemetry";

const TELEMETRY_POLL_MS = 15_000;
const USD_DECIMALS = 2;
const LOAD_FAILED = "The live numbers didn't load. Try again.";
const NOT_CONNECTED = "Not connected";

export function TelemetryStrip() {
  const [data, setData] = useState<StudioTelemetrySnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/studio/telemetry", { cache: "no-store" });
      if (!res.ok) {
        setError(LOAD_FAILED);
        return;
      }
      const next = (await res.json()) as StudioTelemetrySnapshot;
      setData(next);
      setError(null);
    } catch {
      setError(LOAD_FAILED);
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
      <section aria-label="Live numbers" className="mb-5 rounded-[16px] border border-line bg-card p-4">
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
      <section aria-label="Live numbers" className="mb-5 rounded-[16px] border border-line bg-card p-4">
        <p className="text-[14px] text-muted">Loading the live numbers…</p>
      </section>
    );
  }

  const ghSummary = !data.github.ok ? "GitHub didn't answer"
    : data.github.openPrCount === 0 ? "None waiting" : `${data.github.openPrCount} waiting, ${plainStatus(data.github.checks).toLowerCase()}`;
  const siteSummary = `${BUILD_WORDS[data.website.build]}${data.website.onNewest === null ? "" : data.website.onNewest ? ", on the newest code" : ", not on the newest code yet"}`;
  const job = data.runner.lastJob;
  const macSummary = job ? `Last job ${JOB_WORDS[job.result]}, ${new Date(job.atIso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : "No job on record";
  const dbSummary = data.supabase.ok
    ? `Working, ${data.supabase.openDlq} failed jobs`
    : "Needs a look";
  const aiSummary = `$${data.ai.monthSpentUsd.toFixed(USD_DECIMALS)} of $${data.ai.monthCapUsd.toFixed(USD_DECIMALS)}, ${data.ai.errorRatePct}% of answers failed in the last day`;

  return (
    <section aria-label="Live numbers" className="mb-5 rounded-[16px] border border-line bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-semibold text-ink">Live numbers</h2>
          <p className="text-[12px] text-muted">Updates every 15 seconds. Last checked {new Date(data.generatedAt).toLocaleTimeString()}</p>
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
        <MetricCell label="Code changes" value={ghSummary} />
        <MetricCell label="Website" value={siteSummary} />
        <MetricCell label="Database" value={dbSummary} />
        <MetricCell label="Mac Studio" value={macSummary} />
        <MetricCell label="Payments" value={`${data.finance.stripeConfigured ? "Connected" : NOT_CONNECTED}, ${data.finance.ledgerEntries} records`} />
        <MetricCell label="AI cost this month" value={aiSummary} />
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
