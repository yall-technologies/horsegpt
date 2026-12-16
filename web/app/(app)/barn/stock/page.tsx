import type { Metadata } from "next";
import { BarnTabs } from "@/components/barn/barn-tabs";
import { StockBoard } from "@/components/barn/stock-board";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { listStock } from "@/lib/data/barn";

export const metadata: Metadata = { title: "Feed and supply stock" };

export default async function StockPage() {
  const s = await listStock();
  return (
    <>
      <PageHeader title="Feed and supply stock" sub="What you have and how long it lasts. Low stock is flagged." />
      <BarnTabs current="stock" />
      {s.state === "missing" ? <NotSwitchedOn what="Stock" />
        : s.state === "error" && s.rows.length === 0 ? <ErrorState title="Your stock didn't load." body="It may be a weak signal. Reload the page to try again." />
        : <StockBoard items={s.rows} />}
    </>
  );
}
