import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Tabs } from "@/components/ui/tabs";
import { OUTCOME_LABEL, OUTCOME_SHORT, outcomeOf, money, platformLabel, saleDay, sexLabel } from "@/lib/sales/format";

// Section tabs for the sales area (each tab has its own address, so Back works).
export function SalesTabs({ current }: { current: "results" | "catalogs" | "price" | "name" }) {
  return (
    <Tabs label="Sales" current={current} items={[
      { key: "results", href: "/sales", label: "Results" },
      { key: "catalogs", href: "/sales/catalogs", label: "Catalogs" },
      { key: "price", href: "/sales/price", label: "Pricing" },
      { key: "name", href: "/sales/name-check", label: "Names" },
    ]} />
  );
}

export function OutcomeBadge({ status, price, short }: { status: string | null; price: number | null; short?: boolean }) {
  const o = outcomeOf(status, price);
  return <Badge tone={o === "sold" ? "ok" : o === "rna" ? "warn" : "neutral"}>{(short ? OUTCOME_SHORT : OUTCOME_LABEL)[o]}</Badge>;
}

// The price as the sale company reported it, in its own currency. RNA rows show the last bid, labeled.
export function SalePrice({ price, currency, status }: { price: number | null; currency: string | null; status: string | null }) {
  const o = outcomeOf(status, price);
  if (o === "out" || price == null) return <span className="text-muted">No price</span>;
  return (
    <span className="num">
      <span className="font-semibold">{money(price, currency)}</span>
      {o === "rna" && <span className="block text-[13.5px] text-muted">last bid</span>}
    </span>
  );
}

// Source link for one figure: the sale company's page for that hip.
export function SourceLink({ url, platform }: { url: string | null; platform: string | null }) {
  const label = platformLabel(platform);
  if (!url || !/^https:\/\//.test(url)) return <span className="text-[14.5px] text-muted">{label}</span>;
  return <a href={url} target="_blank" rel="noopener noreferrer" className="text-[14.5px] underline">{label}<span className="sr-only"> (opens the sale company&apos;s page)</span></a>;
}

export type SaleRowView = {
  id: string; hip: string | null; horse: string; sire: string | null; dam: string | null; sex: string | null; foal_date: string | null;
  price: number | null; currency: string | null; sale_name: string; sale_date: string | null; result_status: string | null;
  in_foal_to: string | null; source_platform: string | null; source_url: string | null;
};

const pedigree = (r: SaleRowView) => [r.sire, r.dam].filter(Boolean).join(" x ");
const priceHref = (r: SaleRowView) => {
  const p = new URLSearchParams();
  p.set("horse", r.horse);
  if (r.sire) p.set("sire", r.sire);
  if (r.dam) p.set("dam", r.dam);
  if (r.sex) p.set("sex", r.sex);
  if (r.foal_date) p.set("foal", r.foal_date.slice(0, 4));
  return `/sales/price?${p.toString()}`;
};

// Sale results: a table on laptops, cards on phones. Both carry the same facts and the source link.
export function SaleResults({ rows, caption }: { rows: SaleRowView[]; caption: string }) {
  return (
    <>
      <div className="hidden overflow-x-auto rounded-[16px] border border-line bg-card lg:block">
        <table className="w-full text-left text-[15px]">
          <caption className="sr-only">{caption}</caption>
          <thead className="border-b border-line bg-side text-[14px] text-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold">Hip</th>
              <th scope="col" className="px-3 py-3 font-semibold">Horse</th>
              <th scope="col" className="px-3 py-3 font-semibold">Sex</th>
              <th scope="col" className="px-3 py-3 text-right font-semibold">Price</th>
              <th scope="col" className="px-3 py-3 font-semibold">Outcome</th>
              <th scope="col" className="px-3 py-3 font-semibold">Sale</th>
              <th scope="col" className="px-4 py-3 font-semibold">Source</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.id} className="align-top">
                <td className="px-4 py-3 num">{r.hip ?? ""}</td>
                <td className="px-3 py-3">
                  <Link href={priceHref(r)} className="font-semibold long-text">{r.horse}</Link>
                  <span className="block text-[14px] text-muted long-text">{pedigree(r)}{r.in_foal_to ? ` · in foal to ${r.in_foal_to}` : ""}</span>
                </td>
                <td className="px-3 py-3">{sexLabel(r.sex)}{r.foal_date ? <span className="block text-[14px] text-muted num">{r.foal_date.slice(0, 4)}</span> : null}</td>
                <td className="px-3 py-3 text-right"><SalePrice price={r.price} currency={r.currency} status={r.result_status} /></td>
                <td className="px-3 py-3"><OutcomeBadge status={r.result_status} price={r.price} short /></td>
                <td className="px-3 py-3"><span className="block long-text">{r.sale_name}</span><span className="block text-[14px] text-muted">{saleDay(r.sale_date)}</span></td>
                <td className="px-4 py-3"><SourceLink url={r.source_url} platform={r.source_platform} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="grid gap-2 lg:hidden" aria-label={caption}>
        {rows.map((r) => (
          <li key={r.id} className="grid gap-1.5 rounded-[14px] border border-line bg-card px-4 py-3">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <Link href={priceHref(r)} className="font-semibold long-text">{r.horse}</Link>
                <p className="text-[14.5px] text-muted long-text">{pedigree(r)}</p>
              </div>
              <div className="shrink-0 text-right text-[17px]"><SalePrice price={r.price} currency={r.currency} status={r.result_status} /></div>
            </div>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14.5px]">
              <OutcomeBadge status={r.result_status} price={r.price} short />
              <span>{[r.hip ? `Hip ${r.hip}` : null, sexLabel(r.sex), r.foal_date ? `foaled ${r.foal_date.slice(0, 4)}` : null].filter(Boolean).join(" · ")}</span>
            </p>
            {r.in_foal_to && <p className="text-[14.5px]">In foal to {r.in_foal_to}</p>}
            <p className="text-[14.5px] text-muted long-text">{r.sale_name} · {saleDay(r.sale_date)}</p>
            <p><SourceLink url={r.source_url} platform={r.source_platform} /></p>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Pager({ total, offset, size, href }: { total: number; offset: number; size: number; href: (offset: number) => string }) {
  if (total <= size && offset === 0) return <p className="text-[15px] text-muted num">{total} {total === 1 ? "result" : "results"}</p>;
  const from = Math.min(total, offset + 1);
  const to = Math.min(total, offset + size);
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-[15px] text-muted num">{from}–{to} of {total.toLocaleString("en-US")}</p>
      <div className="flex gap-2">
        {offset > 0 ? <Link href={href(Math.max(0, offset - size))} className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-line bg-card px-4 font-semibold text-ink no-underline hover:bg-soft">Previous</Link> : null}
        {to < total ? <Link href={href(offset + size)} className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-line bg-card px-4 font-semibold text-ink no-underline hover:bg-soft">Next</Link> : null}
      </div>
    </nav>
  );
}
