import type { Metadata } from "next";
import Link from "next/link";
import { saleCatalogs } from "@/lib/data/sales";
import { cleanQuery, cleanYear, money, platformLabel, saleDay } from "@/lib/sales/format";
import { buttonClass } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Field, TextInput } from "@/components/care/fields";
import { SalesTabs } from "@/components/sales/parts";

export const metadata: Metadata = { title: "Sale catalogs" };

// Sales list: each sale with its lots, sold, RNA, median and top price (own currency). Open one to rate
// lots and keep private notes while you shop the catalog.
export default async function CatalogsPage({ searchParams }: { searchParams: Promise<{ q?: string; year?: string }> }) {
  const sp = await searchParams;
  const q = cleanQuery(sp.q, 120);
  const year = cleanYear(sp.year);
  const r = await saleCatalogs(q, year);
  return (
    <div className="mx-auto grid max-w-[1100px] gap-4">
      <PageHeader title="Sales" sub="Open a sale to rate lots and keep private notes as you shop the catalog. Only you see your notes." />
      <SalesTabs current="catalogs" />
      <form method="get" role="search" aria-label="Find a sale" className="flex flex-wrap items-end gap-2">
        <Field label="Sale name" htmlFor="c-q" className="min-w-0 flex-1"><TextInput id="c-q" name="q" defaultValue={q} autoComplete="off" placeholder="e.g. Heritage Place Fall" /></Field>
        <Field label="Year" htmlFor="c-year" className="w-28"><TextInput id="c-year" name="year" defaultValue={year ?? ""} inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="2026" /></Field>
        <button type="submit" className={buttonClass("primary", "md", "w-full md:w-auto")}><Icon name="search" size={20} />Find sale</button>
      </form>
      {r.state === "error" ? <ErrorState title="Sales can't be read right now" body="Nothing is lost. Try again in a minute." />
        : r.state === "missing" ? <EmptyState icon="database" title="Sale catalogs aren't switched on yet" body="They appear once the sale records are connected." action={{ label: "Check a name meanwhile", href: "/sales/name-check" }} />
        : !r.rows.length ? <EmptyState icon="search" title={q || year ? "No sales match" : "No sales yet"} body={q || year ? "Try fewer words, like the sale company's name." : "Sales appear as sale companies publish their catalogs."} action={q || year ? { label: "See all sales", href: "/sales/catalogs" } : undefined} />
        : (
          <ul className="grid gap-2 md:grid-cols-2">
            {r.rows.map((c) => (
              <li key={c.sale_name}>
                <Link href={`/sales/catalogs/${encodeURIComponent(c.sale_name)}`} className="grid min-h-16 gap-1 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side">
                  <span className="flex items-start gap-2">
                    <span className="min-w-0 flex-1 font-semibold long-text">{c.sale_name}</span>
                    <Icon name="chevronRight" className="mt-0.5 shrink-0 text-muted" />
                  </span>
                  <span className="text-[15px] text-muted">{[saleDay(c.sale_date), c.sale_location, platformLabel(c.source_platform)].filter(Boolean).join(" · ")}</span>
                  <span className="text-[15px] num">{c.lots.toLocaleString("en-US")} lots · {c.sold.toLocaleString("en-US")} sold · {c.rno.toLocaleString("en-US")} RNA</span>
                  {c.median_price != null && <span className="text-[15px] num">Median {money(c.median_price, c.currency)} · top {money(c.top_price, c.currency)}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      {r.state === "ok" && r.rows.length > 0 && <p className="text-[14.5px] text-muted">Figures from each sale company&apos;s published results, in the sale&apos;s own currency. Each lot inside links to its source.</p>}
    </div>
  );
}
