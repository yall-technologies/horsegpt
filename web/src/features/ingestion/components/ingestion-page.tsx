import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { readLiveFlag } from "@core/policy/live-flag";
import { getMe } from "@core/supabase/server";
import { ButtonLink, EmptyState, PageHeader } from "@core/ui";
import { IMPORTS } from "../config/limits";
import { duePages, listScrapers, recentRuns } from "../server/read-scrapers";
import { ImportJobCard } from "./import-job-card";
import { RunHistory } from "./run-history";

export const ingestionMetadata: Metadata = { title: "Imports" };

export async function IngestionPage() {
  const me = await getMe();
  if (!me?.isAdmin) notFound();
  const [jobs, ran, due, stopped] = await Promise.all([listScrapers(), recentRuns(), duePages(), readLiveFlag("scraper_kill")]);
  return (
    <>
      <PageHeader title="Imports" sub="Jobs that bring in records, and whether each one is on." />
      {stopped && (
        <div role="alert" className="error-box mb-4 grid justify-items-start gap-2">
          <p>All imports are stopped.</p>
          <ButtonLink href="/admin/settings" size="sm">Go to settings</ButtonLink>
        </div>
      )}
      {jobs.state === "error" ? <p role="alert" className="error-box">Imports couldn&rsquo;t load.</p>
        : jobs.rows.length === 0
          ? <EmptyState icon="clock" title="No imports set up" body="Jobs that bring in records show here once they are added." />
          : (
            <ul className="grid gap-3">
              {jobs.rows.map((job) => (
                <ImportJobCard key={job.id} job={job} due={due}
                  lastRan={ran.rows.find((r) => r.scraper_id === job.id)?.fetched_at} />
              ))}
            </ul>
          )}
      <RunHistory runs={ran.rows.slice(0, IMPORTS.runsShown)} failed={ran.state === "error"} />
    </>
  );
}
