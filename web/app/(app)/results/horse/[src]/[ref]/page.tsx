import type { Metadata } from "next";
import { isSrc } from "@/lib/data/results-read";
import { EmptyState } from "@/components/ui/empty-state";
import { ResultHistoryPage } from "@/components/results/history";
import { param } from "@/components/results/format";

export const metadata: Metadata = { title: "Horse results" };

// Every published result for one horse, with totals, money by year, standings and sources.
export default async function HorseResultsPage({ params, searchParams }: { params: Promise<{ src: string; ref: string }>; searchParams: Promise<{ all?: string; n?: string }> }) {
  const { src, ref } = await params;
  const { all, n } = await searchParams;
  if (!isSrc(src)) return <EmptyState className="mt-4" icon="search" title="No results page here" body="This link doesn't point to a results source we hold." action={{ label: "Find results", href: "/results/find" }} />;
  return <ResultHistoryPage kind="horse" src={src} refId={param(ref)} showAll={all === "1"} nameHint={n} />;
}
