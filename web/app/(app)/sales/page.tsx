import type { Metadata } from "next";
import { latestSales, salePriceStats, searchSales } from "@/lib/data/sales";
import { PLATFORMS, cleanQuery, cleanYear, isPlatform } from "@/lib/sales/format";
import { buttonClass } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Pager, SaleResults, SalesTabs } from "@/components/sales/parts";
import { PriceHistory } from "@/components/sales/price-history";

export const metadata: Metadata = { title: "Sale results" };

const SIZE = 25;
type SP = { q?: string; sire?: string; sale?: string; year?: string; platform?: string; sort?: string; offset?: string };

// Sale results and price history: every hip from the sale companies' published results, searchable by
// horse, sire, sale, year and sale company. Buyers and consignors are never shown. Each row links its source.
export default async function SalesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = cleanQuery(sp.q);
  const sire = cleanQuery(sp.sire);
  const sale = cleanQuery(sp.sale, 120);
  const year = cleanYear(sp.year);
  const platform = sp.platform && isPlatform(sp.platform) ? sp.platform : "";
  const sort = sp.sort === "price" ? "price" : "date";
  const offset = Math.max(0, Math.min(5000, Number(sp.offset) || 0));
  const searched = Boolean(q || sire || sale || year || platform);

  const [r, stats] = await Promise.all([
    searched ? searchSales({ q, sire, sale, year, platform, sort, limit: SIZE, offset }) : latestSales(new Date().getUTCFullYear(), { sort, limit: SIZE, offset }),
    sire ? salePriceStats(sire) : Promise.resolve(null),
  ]);
  const href = (o: number, extra: Partial<SP> = {}) => {
    const p = new URLSearchParams();
    const all = { q, sire, sale, year: year ? String(year) : "", platform, sort: sort === "price" ? "price" : "", ...extra };
    for (const [k, v] of Object.entries(all)) if (v) p.set(k, String(v));
    if (o) p.set("offset", String(o));
    const s = p.toString();
    return s ? `/sales?${s}` : "/sales";
  };

  return (
    <div className="mx-auto grid max-w-[1100px] gap-4">
      <PageHeader title="Sale results" sub="Published sale results, each price linked to the sale company's page. Buyers and consignors are never shown." />
      {r.state !== "missing" && <SalesTabs current="results" />}
      {r.state !== "missing" && <form method="get" role="search" aria-label="Search sale results" className="grid grid-cols-2 gap-3 rounded-[16px] border border-line bg-card p-4 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
        <Field label="Horse" htmlFor="s-q"><TextInput id="s-q" name="q" defaultValue={q} autoComplete="off" placeholder="Registered name" /></Field>
        <Field label="Sire" htmlFor="s-sire"><TextInput id="s-sire" name="sire" defaultValue={sire} autoComplete="off" placeholder="e.g. SAMPLE DUSTY DRIFTER" /></Field>
        <button type="submit" className={buttonClass("primary", "md", "col-span-2 w-full lg:col-span-1 lg:w-auto")}><Icon name="search" size={20} />Search sales</button>
        <details className="col-span-2 lg:col-span-3" open={Boolean(sale || year || platform || sort === "price")}>
          <summary className="flex min-h-12 cursor-pointer items-center gap-2 font-semibold"><Icon name="filter" size={20} />More filters{sale || year || platform || sort === "price" ? " (on)" : ""}</summary>
          <div className="grid grid-cols-2 gap-3 pt-2 lg:grid-cols-4">
            <Field label="Sale" htmlFor="s-sale" className="col-span-2 lg:col-span-1"><TextInput id="s-sale" name="sale" defaultValue={sale} autoComplete="off" placeholder="e.g. Fall Sale" /></Field>
            <Field label="Year" htmlFor="s-year"><TextInput id="s-year" name="year" defaultValue={year ?? ""} inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="2026" /></Field>
            <Field label="Sort by" htmlFor="s-sort">
              <Select id="s-sort" name="sort" defaultValue={sort}>
                <option value="date">Newest sale</option>
                <option value="price">Highest price</option>
              </Select>
            </Field>
            <Field label="Sale company" htmlFor="s-platform" className="col-span-2 lg:col-span-1">
              <Select id="s-platform" name="platform" defaultValue={platform}>
                <option value="">All sale companies</option>
                {PLATFORMS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              </Select>
            </Field>
          </div>
        </details>
      </form>}

      {sire && stats && <PriceHistory sire={sire} stats={stats} />}

      {r.state === "error" ? <ErrorState title="Sale results can't be read right now" body="Nothing is lost. Try again in a minute." />
        : r.state === "missing" ? <EmptyState icon="database" title="Sale results aren't switched on yet" body="They appear here once the sale records are connected. Nothing is lost." action={{ label: "Back to Marketplace", href: "/market" }} />
        : !r.rows.length ? (
          <EmptyState icon="search" title={searched ? "No sale results match" : "No sale results from the last two years"}
            body={searched ? "Check the spelling, or search by the sire instead of the horse. Not every sale company publishes every hip." : "Search for a horse, sire or sale above, or open the sales to see older ones."}
            action={searched ? { label: "Clear the search", href: "/sales" } : { label: "See all sales", href: "/sales/catalogs" }} />
        ) : (
          <section aria-labelledby="res-h" className="grid gap-3">
            <h2 id="res-h" className="sr-only">Results</h2>
            <SaleResults rows={r.rows} caption={searched ? "Sale results for your search" : "Latest sale results"} />
            <Pager total={r.total} offset={offset} size={SIZE} href={(o) => href(o)} />
            <p className="text-[14.5px] text-muted">Prices are as each sale company published them, in their own currency (Arqana sells in euros). RNA means the horse didn&apos;t meet its reserve; the price shown is the last bid. Tap a horse to price a similar one.</p>
          </section>
        )}
    </div>
  );
}
