import { getTz } from "@core/config/tz";
import { Fold } from "@core/desk/bits";
import { Listing } from "@core/desk/listing";
import { liveNumbers } from "@core/policy/live";
import { todayIn } from "@/lib/care-dates";
import { proHorses } from "../data/horses";
import { proStock } from "../data/stock";
import { horseChoices } from "../domain/horses";
import { ProFrame, type ProQuery } from "./pro-frame";
import { StockCard } from "./stock-card";
import { StockForm } from "./stock-form";

export async function StockPage({ searchParams }: ProQuery) {
  const query = await searchParams;
  return (
    <ProFrame asked={query.page} tab="stock" title="Stock" sub="Medicine, shoes and supplies on your truck." path="/pro/stock">
      {async ({ page, on }) => {
        const [stock, horses, tz, days] = await Promise.all([proStock(page.id), proHorses(page.id), getTz(), liveNumbers(["pro_due_ahead_days"])]);
        const today = todayIn(tz), choices = horseChoices(horses.rows), live = stock.rows.filter((s) => !s.archived), away = stock.rows.filter((s) => s.archived);
        const card = (s: (typeof stock.rows)[number]) => <li key={s.id}><StockCard item={s} page={page.id} horses={choices} today={today} soon={days.pro_due_ahead_days} drugLog={on.drugLog} /></li>;
        return (
          <>
            {!on.drugLog && <p className="notice">The controlled drug log: This part is switched off right now. What you saved is kept.</p>}
            <Fold title="Add to your stock list" open={stock.state === "ok" && stock.rows.length === 0}><StockForm page={page.id} drugLog={on.drugLog} /></Fold>
            <Listing state={stock.state} count={live.length} what="Your stock" icon="database" empty="Nothing on the list yet" hint="Add something above, then take it in to start the count.">
              <ul className="grid gap-3">{live.map(card)}</ul>
            </Listing>
            {away.length > 0 && <Fold title={`Put away (${away.length})`}><ul className="grid gap-3">{away.map(card)}</ul></Fold>}
          </>
        );
      }}
    </ProFrame>
  );
}
