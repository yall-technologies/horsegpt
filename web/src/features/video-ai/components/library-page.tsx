import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { callName, listHorses } from "@/lib/data/care";
import { videoRules, videoSwitches } from "../data/rules";
import { runPictures } from "../data/run-pictures";
import { listPatterns, listRuns } from "../data/runs";
import { addressOf, hasFilters, NO_FILTERS, PAGE_SIZE, parseFilters, wantOf, type Address } from "../domain/run-filter";
import type { RunCard } from "../domain/run-types";
import { DownloadRuns, type DownloadRow } from "./download-runs";
import { RunFilters, type Choice } from "./run-filters";
import { Pager, RunList } from "./run-list";

export const libraryMetadata: Metadata = { title: "My runs" };

const PATH = "/video/library";
const DOWNLOAD_MAX = 200;

const forDownload = (r: RunCard): DownloadRow => ({
  run_on: r.run_on, horse_name: r.horse_name, arena: r.arena, event_name: r.event_name, pattern: r.pattern, size: r.size, ground: r.ground,
  video_ms: r.video_ms, official_ms: r.official_ms, splits_ms: r.splits_ms, tags: r.tags, audience: r.audience,
});
const arenasIn = (runs: RunCard[]): Choice[] =>
  [...new Map(runs.flatMap((r) => (r.arena_key && r.arena ? [[r.arena_key, r.arena] as const] : [])))].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));

/** Every run the member filmed, with filters kept in the address. */
export async function LibraryPage({ searchParams }: { searchParams: Promise<Address> }) {
  const f = parseFilters(await searchParams);
  const [found, all, horses, patterns, rules, switches] = await Promise.all([
    listRuns("mine", wantOf(f), PAGE_SIZE + 1, (f.page - 1) * PAGE_SIZE), listRuns("mine", {}, DOWNLOAD_MAX), listHorses(), listPatterns(), videoRules(), videoSwitches(),
  ]);
  const runs = found.rows.slice(0, PAGE_SIZE);
  const pictures = await runPictures(runs);
  const add = switches.record ? { label: "Film or add a run", href: "/video/record" } : { label: "Add a run", href: "/video/run-clock" };
  const narrowed = hasFilters(f) || f.page > 1;
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video" className="inline-flex min-h-11 items-center">Video and photo AI</Link></p>
      <PageHeader title="My runs" sub="Every run you filmed or added." action={<ButtonLink href={add.href} variant="primary">{add.label}</ButtonLink>} />
      {(all.rows.length > 0 || narrowed) && (
        <RunFilters path={PATH} filters={f} dates choices={{
          horses: horses.rows.map((h) => ({ value: h.id, label: callName(h) })), arenas: arenasIn(all.rows),
          patterns: patterns.map((p) => ({ value: p.key, label: p.name })), tags: rules.tags, ground: rules.ground,
        }} />
      )}
      {found.failed ? (
        <ErrorState title="Your runs didn't load" body="It may be a weak signal. Reload the page to try again." />
      ) : runs.length > 0 ? (
        <RunList runs={runs} pictures={pictures} />
      ) : narrowed ? (
        <EmptyState icon="search" title="No runs match" body="Take a filter off to see more of your runs." action={{ label: "Show all my runs", href: addressOf(PATH, NO_FILTERS) }} />
      ) : (
        <EmptyState icon="video" title="No runs yet" body="Film a run or add a video you already have. It will be kept here." action={add} />
      )}
      <Pager newer={f.page > 1 ? addressOf(PATH, { ...f, page: f.page - 1 }) : null} older={found.rows.length > PAGE_SIZE ? addressOf(PATH, { ...f, page: f.page + 1 }) : null} />
      {all.rows.length > 0 && (
        <div className="mt-6 grid justify-items-start gap-1">
          <DownloadRuns rows={all.rows.map(forDownload)} />
          {all.rows.length === DOWNLOAD_MAX && <p className="text-[14px] text-muted">The file holds your newest {DOWNLOAD_MAX} runs.</p>}
        </div>
      )}
    </>
  );
}
