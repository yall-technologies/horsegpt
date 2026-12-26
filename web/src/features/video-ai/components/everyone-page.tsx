import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { videoRules, videoSwitches } from "../data/rules";
import { runPictures } from "../data/run-pictures";
import { listPatterns, listRuns } from "../data/runs";
import { addressOf, hasFilters, NO_FILTERS, PAGE_SIZE, parseFilters, wantOf, type Address } from "../domain/run-filter";
import { RunFilters } from "./run-filters";
import { Pager, RunList } from "./run-list";

export const everyoneMetadata: Metadata = { title: "Everybody's runs" };

const PATH = "/video/everyone";

/** Runs members opened to everybody, and runs from the people and horses the member follows. */
export async function EveryonePage({ searchParams }: { searchParams: Promise<Address> }) {
  const [switches, address] = await Promise.all([videoSwitches(), searchParams]);
  if (!switches.everyone) notFound();
  const following = address.tab === "following";
  const keep: Record<string, string> = following ? { tab: "following" } : {};
  const f = { ...parseFilters(address), horse: "", arena: "", from: "", to: "" };
  const [found, patterns, rules] = await Promise.all([
    listRuns(following ? "following" : "everyone", wantOf(f), PAGE_SIZE + 1, (f.page - 1) * PAGE_SIZE), listPatterns(), videoRules(),
  ]);
  const runs = found.rows.slice(0, PAGE_SIZE);
  const pictures = await runPictures(runs);
  const add = switches.record ? { label: "Film or add a run", href: "/video/record" } : { label: "Add a run", href: "/video/run-clock" };
  return (
    <>
      <p className="mb-2 text-[15px]"><Link href="/video" className="inline-flex min-h-11 items-center">Video and photo AI</Link></p>
      <PageHeader title="Everybody's runs" sub="Members choose who sees each run." />
      <Tabs label="Whose runs" current={following ? "following" : "everyone"} items={[
        { key: "everyone", href: PATH, label: "Everybody" }, { key: "following", href: `${PATH}?tab=following`, label: "Following" },
      ]} />
      <RunFilters path={PATH} filters={f} keep={keep} choices={{ patterns: patterns.map((p) => ({ value: p.key, label: p.name })), tags: rules.tags, ground: rules.ground }} />
      {found.failed ? (
        <ErrorState title="The runs didn't load" body="It may be a weak signal. Reload the page to try again." />
      ) : runs.length > 0 ? (
        <RunList runs={runs} pictures={pictures} />
      ) : hasFilters(f) || f.page > 1 ? (
        <EmptyState icon="search" title="No runs match" body="Take a filter off to see more runs." action={{ label: "Show all of them", href: addressOf(PATH, NO_FILTERS, keep) }} />
      ) : following ? (
        <EmptyState icon="user" title="Nothing from people or horses you follow yet" body="Open a run you like and follow the horse. Its new runs will show here." action={{ label: "See everybody's runs", href: PATH }} />
      ) : (
        <EmptyState icon="video" title="No runs are open to everybody yet" body="Yours can be the first. You choose who sees each run." action={add} />
      )}
      <Pager newer={f.page > 1 ? addressOf(PATH, { ...f, page: f.page - 1 }, keep) : null} older={found.rows.length > PAGE_SIZE ? addressOf(PATH, { ...f, page: f.page + 1 }, keep) : null} />
    </>
  );
}
