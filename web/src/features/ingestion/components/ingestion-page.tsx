import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { EmptyState, PageHeader } from "@core/ui";
import { listScrapers } from "../server/read-scrapers";
import { singleReadExit } from "../domain/worker-gate";

export const ingestionMetadata: Metadata = { title: "Ingestion" };

export async function IngestionPage() {
  const me = await getMe();
  if (!me?.isAdmin) notFound();
  const scrapers = await listScrapers();
  return (
    <>
      <PageHeader title="Ingestion workers" sub="Kill, cadence, and rate live in Admin Studio. Empty queues exit as no-work." />
      {scrapers.rows.length === 0
        ? <EmptyState icon="clock" title="No scrapers configured" body="Run the Lane 5 ingestion change file to register workers." />
        : (
          <ul className="grid gap-2">
            {scrapers.rows.map((s) => (
              <li key={s.id} className="rounded-[12px] border border-line p-3">
                {s.label} · {s.enabled ? "On" : "Off"} · {s.last_exit || singleReadExit(s.enabled, 0, false)}
              </li>
            ))}
          </ul>
        )}
    </>
  );
}
