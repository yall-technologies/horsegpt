import "server-only";
import type { Metadata } from "next";
import Link from "next/link";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { ButtonLink } from "@core/ui/button";
import { PageHeader } from "@core/ui/page-header";
import { EmptyState } from "@core/ui/empty-state";
import { todayIn } from "@/lib/care-dates";
import { allAnimals } from "../data/stock";
import { BoardBody } from "./board-body";
import { readQuery } from "./board-rows";
import { StockNav } from "./stock-nav";

export const boardMetadata: Metadata = { title: "Cattle and stock" };
const LINK = "inline-flex min-h-11 items-center underline";

/** The /stock screen. */
export async function BoardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = readQuery(await searchParams);
  const [tz, jobs, { missing }] = await Promise.all([getTz(), readLiveFlag("stock_jobs"), allAnimals()]);
  const title = { title: "Cattle and stock", sub: "Roping steers, cutting and penning cattle, goats and more: tags, use, rest and health." };
  if (missing) return <><PageHeader {...title} /><EmptyState icon="flag" title="Stock records aren't switched on yet" body="Nothing is lost. It opens here as soon as it's ready." action={{ label: "Back to Barn care", href: "/barn" }} /></>;
  return (
    <>
      <PageHeader {...title} action={<ButtonLink href="/stock/new" variant="primary" icon="plus">Add an animal</ButtonLink>} />
      <StockNav current="list" jobs={jobs} />
      {query.deleted && <p role="status" className="mb-4 rounded-[12px] border border-line bg-ok-soft px-3 py-2">Deleted.</p>}
      <p className="mb-4 flex flex-wrap gap-x-4">
        <Link href="/stock/import" className={LINK}>Add many at once</Link>
        <Link href="/print/stock" className={LINK}>Print list</Link>
        <a href="/stock/csv" download className={LINK}>Download spreadsheet</a>
        <Link href="/brands" className={LINK}>Brands</Link>
        <Link href="/stock/words" className={LINK}>Your lists</Link>
      </p>
      <BoardBody query={query} today={todayIn(tz)} />
    </>
  );
}
