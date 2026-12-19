import type { Metadata } from "next";
import { isSrc } from "../data/published-read";
import { EmptyState } from "@core/ui/empty-state";
import { ResultHistoryPage } from "../components/history";
import { param } from "../components/format";
import { track } from "../data/telemetry";

export const riderResultsMetadata: Metadata = { title: "Rider results" };

// Every published result for one rider, with totals, money by year, standings and sources.
export async function RiderResultsPage({ params, searchParams }: { params: Promise<{ src: string; ref: string }>; searchParams: Promise<{ all?: string; n?: string; sort?: string }> }) {
  track("rider_views");
  const { src, ref } = await params;
  const { all, n, sort } = await searchParams;
  if (!isSrc(src)) return <EmptyState className="mt-4" icon="search" title="No results page here" body="This link doesn't point to a results source we hold." action={{ label: "Find results", href: "/results/find" }} />;
  return <ResultHistoryPage kind="rider" src={src} refId={param(ref)} showAll={all === "1"} nameHint={n} sort={sort} />;
}
