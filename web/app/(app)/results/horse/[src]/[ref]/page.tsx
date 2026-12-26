import type { Metadata } from "next";
import { isSrc } from "@/lib/data/results-read";
import { horseNameBySource } from "@/lib/data/entities";
import { EmptyState } from "@core/ui/empty-state";
import type { ViewQuery } from "@features/results-standings/server";
import { ResultHistoryPage } from "@/components/results/history";
import { param } from "@/components/results/format";

export async function generateMetadata({ params, searchParams }: { params: Promise<{ src: string; ref: string }>; searchParams: Promise<{ n?: string }> }): Promise<Metadata> {
  const { src, ref } = await params;
  const { n } = await searchParams;
  const name = n?.trim().slice(0, 120) || (isSrc(src) ? await horseNameBySource(src, param(ref)) : null);
  return { title: name ? `${name} · Horse results` : "Horse results" };
}

// Every published result for one horse, with totals, money by year, standings and sources.
export default async function HorseResultsPage({ params, searchParams }: { params: Promise<{ src: string; ref: string }>; searchParams: Promise<ViewQuery & { all?: string; n?: string }> }) {
  const { src, ref } = await params;
  const q = await searchParams;
  if (!isSrc(src)) return <EmptyState className="mt-4" icon="search" title="No results page here" body="This link doesn't point to a results source we hold." action={{ label: "Find results", href: "/results/find" }} />;
  return <ResultHistoryPage kind="horse" src={src} refId={param(ref)} query={q} nameHint={q.n} />;
}
