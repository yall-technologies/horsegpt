import type { Metadata } from "next";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { StockBoard } from "@/components/barn/stock-board";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { listInventory } from "@/lib/data/inventory";
import { getTz } from "@core/config/tz";
import { LowFeed } from "@features/feed-tack-store/server";

export const metadata: Metadata = { title: "Feed and supply stock" };

export default async function StockPage() {
  const tz = await getTz();
  const s = await listInventory();
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Feed and supply stock" sub="What you have, how long it lasts, what to buy, and what it costs. Medicines you give are taken out of stock." />
      <BarnTabs current="stock" />
      {s.state === "missing" ? <NotSwitchedOn what="Stock" />
        : s.state === "error" && s.rows.length === 0 ? <ErrorState title="Your stock didn't load." body="It may be a weak signal. Reload the page to try again." />
        : <><LowFeed items={s.rows} /><StockBoard items={s.rows} today={todayIn(tz)} /></>}
    </>
  );
}
