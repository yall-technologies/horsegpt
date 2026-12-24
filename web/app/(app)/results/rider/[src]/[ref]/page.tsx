import { pageTitle } from "@core/data/page-title";
import { isSrc } from "@/lib/data/results-read";
import { EmptyState } from "@core/ui/empty-state";
import { ResultHistoryPage } from "@/components/results/history";
import { param } from "@/components/results/format";

export const generateMetadata = pageTitle("Rider results", async (_, { n }) => (typeof n === "string" && n.trim() ? `${n.trim().slice(0, 120)} · Rider results` : null));

// Every published result for one rider, with totals, money by year, standings and sources.
export default async function RiderResultsPage({ params, searchParams }: { params: Promise<{ src: string; ref: string }>; searchParams: Promise<{ all?: string; n?: string }> }) {
  const { src, ref } = await params;
  const { all, n } = await searchParams;
  if (!isSrc(src)) return <EmptyState className="mt-4" icon="search" title="No results page here" body="This link doesn't point to a results source we hold." action={{ label: "Find results", href: "/results/find" }} />;
  return <ResultHistoryPage kind="rider" src={src} refId={param(ref)} showAll={all === "1"} nameHint={n} />;
}
