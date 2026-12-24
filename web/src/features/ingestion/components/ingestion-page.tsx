import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { EmptyState, PageHeader } from "@core/ui";
import { listScrapers } from "../server/read-scrapers";
import { listSources } from "../server/read-sources";
import { SourceAdd } from "./source-add";
import { SourceList } from "./source-list";
import { singleReadExit } from "../domain/worker-gate";

export const ingestionMetadata: Metadata = { title: "Ingestion" };

export async function IngestionPage() {
  const me = await getMe();
  if (!me?.isAdmin) notFound();
  const [scrapers, sources] = await Promise.all([listScrapers(), listSources()]);
  return (
    <>
      <PageHeader title="Imports" sub="Where records come from, and whether each source and job is on." />
      {scrapers.rows.length === 0
        ? <EmptyState icon="clock" title="No imports set up" body="Jobs that bring in records show here once they are added." />
        : (
          <ul className="grid gap-2">
            {scrapers.rows.map((s) => (
              <li key={s.id} className="rounded-[12px] border border-line p-3">
                {s.label} · {s.enabled ? "On" : "Off"} · {s.last_exit || singleReadExit(s.enabled, 0, false)}
              </li>
            ))}
          </ul>
        )}
      <section aria-labelledby="sources" className="mt-8 grid gap-3">
        <h2 id="sources" className="text-[20px] font-bold">Outside sources</h2>
        {sources.state !== "ok" ? <p role="alert" className="error-box">Sources couldn&rsquo;t load. Try again.</p> : <SourceList rows={sources.rows} />}
        <h3 className="text-[17px] font-semibold">Add a site that isn&rsquo;t listed</h3>
        <SourceAdd />
      </section>
    </>
  );
}
