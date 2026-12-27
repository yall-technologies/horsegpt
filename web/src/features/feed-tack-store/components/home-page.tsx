import "server-only";
import Link from "next/link";
import { TextInput } from "@/components/care/fields";
import { isYmd } from "@/lib/care-dates";
import { addDay } from "@core/forms/days";
import { dollars } from "@core/forms/show";
import { liveNumbers } from "@core/policy/live";
import { Button } from "@core/ui";
import { shopOrders } from "@features/marketplace/server";
import { MONTH_DAYS, WEEK_DAYS } from "../config/limits";
import { accountRows, items, numbers, sizes, specials, stopsOn, toDeliver } from "../data/store";
import { isOpen } from "../domain/orders";
import { stockRows } from "../domain/stock";
import { CARD, Fact, linkClass, NotLoaded, Part } from "./counter-frame";
import { CounterGate, type Ready } from "./counter-gate";

type Query = { from?: string; to?: string };

async function ToDo({ r }: { r: Ready }) {
  const shop = r.shop.id;
  const [orders, stops, waiting, mine, accounts, all, { shop_low_stock: usual }] = await Promise.all([
    shopOrders(shop), stopsOn(shop, r.today), toDeliver(shop), specials(shop), accountRows(shop), sizes(shop), liveNumbers(["shop_low_stock"]),
  ]);
  const known = await items([...new Set(all.rows.map((s) => s.product))]);
  const failed = [orders, stops, waiting, mine, accounts, all, known].some((x) => x.failed);
  const jobs = [
    { href: "/counter/orders", words: "Orders to do", n: orders.rows.filter(isOpen).length },
    { href: "/counter/delivery", words: "Stops left today", n: stops.rows.filter((s) => !s.done_at && !s.missed).length },
    { href: "/counter/delivery", words: "Orders waiting for a delivery day", n: waiting.rows.length },
    { href: "/counter/orders#special", words: "Special orders here for pickup", n: mine.rows.filter((x) => x.status === "arrived").length },
    { href: "/counter/stock?low=1", words: "Things running low", n: stockRows(all.rows, [], known.rows, usual).filter((s) => s.low).length },
    { href: "/counter/accounts", words: "House accounts that are late", n: accounts.rows.filter((a) => a.late).length },
    { href: "/counter/accounts", words: "Accounts not billed yet", n: accounts.rows.filter((a) => Number(a.not_billed_cents) > 0).length },
  ].filter((j) => j.n > 0);
  return (
    <Part id="todo" title="To do">
      {failed && <NotLoaded what="Part of this list" />}
      {jobs.length ? (
        <ul aria-label="To do" className="grid gap-2 sm:grid-cols-2">
          {jobs.map((j) => <li key={j.words} className={`${CARD} grid-cols-[minmax(0,1fr)_auto] items-center`}><Link href={j.href} className={linkClass}>{j.words}</Link><span className="text-[20px] font-bold num">{j.n}</span></li>)}
        </ul>
      ) : !failed && <p className="text-muted">Nothing waiting right now.</p>}
    </Part>
  );
}
async function Numbers({ r, from, to }: { r: Ready; from: string; to: string }) {
  const { row, failed } = await numbers(r.shop.id, from, to);
  const spans = [["Today", r.today], ["7 days", addDay(r.today, 1 - WEEK_DAYS)], ["30 days", addDay(r.today, 1 - MONTH_DAYS)]] as const;
  return (
    <Part id="numbers" title="Numbers">
      <nav aria-label="How far back" className="flex flex-wrap gap-4">
        {spans.map(([label, since]) => <Link key={label} href={`/counter?from=${since}&to=${r.today}#numbers`} aria-current={from === since && to === r.today ? "page" : undefined} className={linkClass}>{label}</Link>)}
      </nav>
      <form className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1"><span className="font-semibold">From</span><TextInput type="date" name="from" required defaultValue={from} /></label>
        <label className="grid gap-1"><span className="font-semibold">To</span><TextInput type="date" name="to" required defaultValue={to} /></label>
        <Button type="submit">Show</Button>
      </form>
      {failed || !row ? <NotLoaded what="Your numbers" /> : (
        <div className={CARD}>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Fact label="Sales">{row.sales}</Fact><Fact label="Paid at the sale">{dollars(row.taken_cents)}</Fact><Fact label="Put on accounts">{dollars(row.account_cents)}</Fact>
            <Fact label="Sales tax">{dollars(row.tax_cents)}</Fact><Fact label="Sold with no tax">{dollars(row.taxfree_cents)}</Fact><Fact label="Owed to you today">{dollars(row.owed_cents)}</Fact>
          </dl>
          {row.reasons.length > 0 && <><h3 className="text-[16px]">Why there was no tax</h3><ul>{row.reasons.map((x) => <li key={x.reason} className="flex justify-between gap-3"><span className="min-w-0 long-text">{x.reason}</span><span className="num">{dollars(x.cents)}</span></li>)}</ul></>}
        </div>
      )}
    </Part>
  );
}
function Home({ r, asked }: { r: Ready; asked: Query }) {
  const to = isYmd(asked.to) ? asked.to : r.today, since = isYmd(asked.from) ? asked.from : addDay(to, 1 - WEEK_DAYS);
  return <><ToDo r={r} /><Numbers r={r} from={since > to ? to : since} to={to} /></>;
}
export async function HomePage({ searchParams }: { searchParams: Promise<Query> }) {
  const asked = await searchParams;
  return <CounterGate tab="counter" title="Counter">{(r) => <Home r={r} asked={asked} />}</CounterGate>;
}
