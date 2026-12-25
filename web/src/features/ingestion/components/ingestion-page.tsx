import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";
import { EmptyState, PageHeader } from "@core/ui";
import { listScrapers } from "../server/read-scrapers";
import { readPulls } from "../server/read-pulls";
import { lastRunWords } from "../domain/worker-gate";
import { PullList } from "./pull-list";

export const ingestionMetadata: Metadata = { title: "Ingestion" };

export async function IngestionPage() {
  const me = await getMe();
  if (!me?.isAdmin) notFound();
  const [scrapers, pulls, tz] = await Promise.all([listScrapers(), readPulls(), getTz()]);
  return (
    <>
      <PageHeader title="Imports" sub="Where records come from, when each source last loaded, and the jobs set up in the app." />
      <section aria-labelledby="pulls" className="mb-8 grid gap-3">
        <h2 id="pulls" className="text-[20px] font-semibold">Sources</h2>
        <PullList rows={pulls.rows} now={pulls.readAt} tz={tz} />
      </section>
      <h2 className="mb-3 text-[20px] font-semibold">Jobs in the app</h2>
      {scrapers.rows.length === 0
        ? <EmptyState icon="clock" title="No imports set up" body="Jobs that bring in records show here once they are added." />
        : (
          <ul className="grid gap-2">
            {scrapers.rows.map((s) => (
              <li key={s.id} className="rounded-[12px] border border-line p-3">
                {s.label} · {s.enabled ? "On" : "Off"} · {lastRunWords(s.enabled, s.last_exit, s.ingest_runs?.[0]?.fetched_at ?? null)}
              </li>
            ))}
          </ul>
        )}
    </>
  );
}
