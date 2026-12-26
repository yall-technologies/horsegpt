import type { Metadata } from "next";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { readLiveFlag } from "@core/policy/live-flag";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { allAnimals, herdMembers, onHold } from "../data/stock";
import { isUuid } from "../domain/form";
import { holdUntil } from "../domain/ready";
import { byTag, isHere } from "../domain/words";
import { sellAbout, sellTitle } from "../domain/sell-facts";
import { SellForm } from "./sell-form";

export const sellMetadata: Metadata = { title: "Sell stock" };

// Turn some of your own animals into a Marketplace ad.
export async function SellPage({ searchParams }: { searchParams: Promise<{ ids?: string; herd?: string }> }) {
  const sp = await searchParams;
  const today = todayIn(await getTz());
  const [on, animals, members, care, { userId }] = await Promise.all([readLiveFlag("stock_to_market"), allAnimals(), herdMembers(), onHold(today), db()]);
  const head = <PageHeader title="Sell stock" sub="Make a Marketplace ad from your records." />;
  if (!on) return <>{head}<EmptyState title="Selling from your stock list is switched off" body="Your animals and records are not changed." action={{ label: "Back to your stock", href: "/stock" }} /></>;
  if (animals.failed || members.failed || care.failed) return <>{head}<ErrorState title="Your stock can't be read right now" body="Nothing is lost. Try again in a minute." /></>;
  const wanted = new Set(isUuid(sp.herd) ? members.rows.filter((m) => m.herd_id === sp.herd).map((m) => m.stock_id) : (sp.ids ?? "").split(",").filter(isUuid));
  const rows = animals.rows.filter((a) => wanted.has(a.id) && a.owner_id === userId && isHere(a)).sort(byTag);
  if (!rows.length) return <>{head}<EmptyState title="There is nothing here to sell" body="Pick animals of your own that are still in use or resting." action={{ label: "Pick from your stock", href: "/stock" }} /></>;
  const held = rows.flatMap((a) => { const until = holdUntil(care.rows.filter((c) => c.stock_id === a.id), today); return until ? [{ id: a.id, tag: a.tag, until }] : []; });
  return (
    <>
      {head}
      <p className="mb-3 long-text">{`${rows.length} head: tags ${rows.map((a) => a.tag).join(", ")}`}</p>
      <Card><SellForm ids={rows.map((a) => a.id)} title={sellTitle(rows)} about={sellAbout(rows, today)} held={held} /></Card>
    </>
  );
}
