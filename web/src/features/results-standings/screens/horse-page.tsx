import type { Metadata } from "next";
import { isSrc } from "../data/published-read";
import { horseNameBySource } from "@/lib/data/entities";
import { EmptyState } from "@core/ui/empty-state";
import { ResultHistoryPage } from "../components/history";
import { param } from "../components/format";
import { track } from "../data/telemetry";
import { FIELD } from "../config/limits";

export async function horseResultsMetadata({ params, searchParams }: { params: Promise<{ src: string; ref: string }>; searchParams: Promise<{ n?: string }> }): Promise<Metadata> {
  const { src, ref } = await params;
  const { n } = await searchParams;
  const name = n?.trim().slice(0, FIELD.name) || (isSrc(src) ? await horseNameBySource(src, param(ref)) : null);
  return { title: name ? `${name} · Horse results` : "Horse results" };
}

// Every published result for one horse, with totals, money by year, standings and sources.
export async function HorseResultsPage({ params, searchParams }: { params: Promise<{ src: string; ref: string }>; searchParams: Promise<{ all?: string; n?: string; sort?: string }> }) {
  track("horse_views");
  const { src, ref } = await params;
  const { all, n, sort } = await searchParams;
  if (!isSrc(src)) return <EmptyState className="mt-4" icon="search" title="No results page here" body="This link doesn't point to a results source we hold." action={{ label: "Find results", href: "/results/find" }} />;
  return <ResultHistoryPage kind="horse" src={src} refId={param(ref)} showAll={all === "1"} nameHint={n} sort={sort} />;
}
