import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { EmptyState, PageHeader } from "@core/ui";
import { fmtDay } from "@/lib/care-dates";
import { lastRuns, listScrapers } from "../server/read-scrapers";
import { singleReadExit } from "../domain/worker-gate";

export const ingestionMetadata: Metadata = { title: "Ingestion" };

export async function IngestionPage() {
  const me = await getMe();
  if (!me?.isAdmin) notFound();
  const [scrapers, ran] = await Promise.all([listScrapers(), lastRuns()]);
  return (
    <>
      <PageHeader title="Imports" sub="Jobs that bring in records, and whether each one is on." />
      {scrapers.rows.length === 0
        ? <EmptyState icon="clock" title="No imports set up" body="Jobs that bring in records show here once they are added." />
        : (
          <ul className="grid gap-2">
            {scrapers.rows.map((s) => (
              <li key={s.id} className="rounded-[12px] border border-line p-3">
                {s.label} · {s.enabled ? "On" : "Off"} · {ran.has(s.id) ? `Last ran ${fmtDay(ran.get(s.id))} · ${s.last_exit || singleReadExit(s.enabled, 0, false)}` : "Has never run"}
              </li>
            ))}
          </ul>
        )}
    </>
  );
}
