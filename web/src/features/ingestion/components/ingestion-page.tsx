import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { listScrapers } from "../server/read-scrapers";

export const ingestionMetadata: Metadata = { title: "Ingestion" };

export async function IngestionPage() {
  const scrapers = await listScrapers();
  return (
    <>
      <PageHeader title="Ingestion workers" sub="Kill, cadence, and rate live in Admin Studio. Empty queues exit as no-work." />
      <ul className="grid gap-2">
        {scrapers.rows.map((s) => (
          <li key={s.id} className="rounded-[12px] border border-line p-3">
            {s.label} · {s.enabled ? "On" : "Off"} · {s.last_exit}
          </li>
        ))}
      </ul>
    </>
  );
}
