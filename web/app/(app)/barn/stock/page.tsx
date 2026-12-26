import type { Metadata } from "next";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { StockBoard } from "@/components/barn/stock-board";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { barnScope } from "@/lib/data/barn-scope";
import { listInventory } from "@/lib/data/inventory";
import { BarnChoice, stockSlots } from "@features/barn-manager/server";
import { getTz } from "@core/config/tz";

export const metadata: Metadata = { title: "Feed and supply stock" };

export default async function StockPage() {
  const tz = await getTz();
  const [s, slots] = await Promise.all([listInventory(await barnScope()), stockSlots()]);
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Feed and supply stock" sub="What you have, how long it lasts, what to buy, and what it costs. Medicines you give are taken out of stock." />
      <BarnTabs current="stock" />
      <BarnChoice />
      {s.state === "missing" ? <NotSwitchedOn what="Stock" />
        : s.state === "error" && s.rows.length === 0 ? <ErrorState title="Your stock didn't load." body="It may be a weak signal. Reload the page to try again." />
        : <StockBoard items={s.rows} today={todayIn(tz)} slots={slots} />}
    </>
  );
}
