import type { Metadata } from "next";
import Link from "next/link";
import { myResultsByHorse } from "../data/member-results";
import { dollars } from "@features/uploads-documents";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { ButtonLink } from "@core/ui/button";
import { ResultHistory } from "@features/uploads-documents";
import { ResultsTabs } from "../components/results-tabs";
import { resultsRules } from "../data/rules";
import { liveNow, myFollowed, pinsOf, timelineSources } from "../data/home-read";
import { filterChoices, filterTimeline, mergeTimeline, readFilter } from "../domain/timeline";
import { LiveNowRow } from "../components/live-now-row";
import { PinsRow } from "../components/pins-row";
import { TimelineList } from "../components/timeline-list";
import { FIELD } from "../config/limits";
import { opened } from "../data/telemetry";

export const resultsMetadata: Metadata = { title: "Results" };
type SP = Promise<Record<string, string | string[] | undefined>>;

// Results home (W50, RS-49): Live now first when anything is posting, then pins, then the My Results timeline
// (mine and followed, newest first, with filters), then every result for the member's horses grouped by horse.
// Each part has its own Admin switch and its numbers are Admin settings.
export async function ResultsPage({ searchParams }: { searchParams?: SP }) {
  const sp = (await searchParams) ?? {};
  const rules = await resultsRules();
  opened();
  const followed = rules.on("results_follows") || rules.on("results_pins") ? await myFollowed() : [];
  const [r, live, tl] = await Promise.all([
    myResultsByHorse(),
    rules.on("results_live") && rules.on("results_trending") ? liveNow(rules.setting("results_live_rows") ?? 0) : Promise.resolve({ ok: true, rows: [] }),
    timelineSources(rules.setting("results_timeline_rows") ?? 0, rules.on("results_follows") ? followed : []),
  ]);
  const all = mergeTimeline(tl.lists, rules.setting("results_timeline_rows") ?? 0);
  const filter = readFilter(sp, FIELD.board);
  const header = (sub?: string) => (
    <PageHeader title="Results" sub={sub ?? "Runs, placings and money for your horses, each with its source."}>
      <div className="mt-3"><ButtonLink href="/chat?attach=1" variant="secondary" icon="plus" size="sm">Add a report or results sheet</ButtonLink></div>
    </PageHeader>
  );
  const top = (
    <>
      <ResultsTabs current="mine" />
      <LiveNowRow rows={live.rows} />
      {rules.on("results_pins") ? <PinsRow pins={pinsOf(followed)} back="/results" /> : null}
      {all.length || Object.keys(filter).length ? <TimelineList lines={filterTimeline(all, filter)} choices={filterChoices(all)} filter={filter} /> : null}
    </>
  );
  if (!r.ok) return <>{header()}{top}<ErrorState title={r.missing ? "Results aren't switched on yet" : "Results can't be read right now"} body={r.error} /></>;
  if (!r.data.length) {
    return (
      <>
        {header()}
        {top}
        <EmptyState icon="ribbon" title="We don't have your results yet"
          body={<>Add an Equistat report, a results sheet or a photo of a draw sheet and I&apos;ll file every run. Or <Link href="/results/find" className="underline">find published results</Link> for any horse or rider.</>}
          action={{ label: "Add a report in chat", href: "/chat?attach=1" }} />
      </>
    );
  }
  const won = r.data.reduce((t, g) => t + g.won, 0);
  const runs = r.data.reduce((t, g) => t + g.runs, 0);
  return (
    <>
      {header(`${r.data.length} ${r.data.length === 1 ? "horse" : "horses"} · ${runs} results · ${dollars(won)} won in HorseGPT data. Money only counts what we hold, never called lifetime.`)}
      {top}
      <h2 className="text-[19px]">By horse</h2>
      <div className="grid grid-cols-1 gap-5">
        {r.data.map((g) => <ResultHistory key={g.horse} group={g} limit={12} />)}
      </div>
    </>
  );
}
