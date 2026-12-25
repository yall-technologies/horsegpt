"use client";
import { useCallback, useEffect, useState } from "react";
import { githubTime } from "@core/observability/plain-words";
import { stripValues } from "../domain/strip-values";
import type { StudioTelemetrySnapshot } from "../server/telemetry";

const TELEMETRY_POLL_MS = 15_000;
const LOAD_FAILED = "The live numbers didn't load. Try again.";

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

  const values = stripValues(data);

  return (
    <section aria-label="Live numbers" className="mb-5 rounded-[16px] border border-line bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-semibold text-ink">Live numbers</h2>
          <p className="text-[12px] text-muted">Updates every 15 seconds. Last checked {new Date(data.generatedAt).toLocaleTimeString()}. {githubTime(data.github.readAtIso)}</p>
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
        {values.map(([label, value]) => <MetricCell key={label} label={label} value={value} />)}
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
