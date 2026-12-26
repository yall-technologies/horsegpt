import "server-only";
import type { Metadata } from "next";
import Link from "next/link";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { ButtonLink } from "@core/ui/button";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { BoardBody } from "./board-body";
import { readQuery } from "./board-rows";
import { StockNav } from "./stock-nav";

export const boardMetadata: Metadata = { title: "Cattle and stock" };
const LINK = "inline-flex min-h-11 items-center underline";

/** The /stock screen. */
export async function BoardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = readQuery(await searchParams);
  const [tz, jobs] = await Promise.all([getTz(), readLiveFlag("stock_jobs")]);
  return (
    <>
      <PageHeader title="Cattle and stock" sub="Roping steers, cutting and penning cattle, goats and more: tags, use, rest and health."
        action={<ButtonLink href="/stock/new" variant="primary" icon="plus">Add an animal</ButtonLink>} />
      <StockNav current="list" jobs={jobs} />
      {query.deleted && <p role="status" className="mb-4 rounded-[12px] border border-line bg-ok-soft px-3 py-2">Deleted.</p>}
      <p className="mb-4 flex flex-wrap gap-x-4">
        <Link href="/stock/import" className={LINK}>Add many at once</Link>
        <Link href="/print/stock" className={LINK}>Print list</Link>
        <a href="/stock/csv" download className={LINK}>Download spreadsheet</a>
        <Link href="/stock/words" className={LINK}>Your lists</Link>
      </p>
      <BoardBody query={query} today={todayIn(tz)} />
    </>
  );
}
