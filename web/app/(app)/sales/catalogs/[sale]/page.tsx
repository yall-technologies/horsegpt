import { pageTitle } from "@core/data/page-title";
import Link from "next/link";
import { myNotesForSale, searchSales } from "@/lib/data/sales";
import { platformLabel, saleDay, sexLabel } from "@/lib/sales/format";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { NoteForm } from "@/components/sales/note-form";
import { OutcomeBadge, Pager, SalePrice, SourceLink } from "@/components/sales/parts";

import { need } from "@core/data/need";
export const generateMetadata = pageTitle<{ sale: string }>("Sale catalog", async ({ sale }) => decodeURIComponent(sale).slice(0, 160));

const SIZE = 50;

// One sale's lots with my private notes and 1-5 ratings (horsegpt.sale_notes). "My notes" shows only the lots I noted.
export default async function CatalogPage({ params, searchParams }: { params: Promise<{ sale: string }>; searchParams: Promise<{ mine?: string; offset?: string }> }) {
  const { sale: raw } = await params;
  const sale = decodeURIComponent(raw).slice(0, 160);
  const sp = await searchParams;
  const mine = sp.mine === "1";
  const offset = Math.max(0, Math.min(5000, Number(sp.offset) || 0));
  const [lots, notes] = await Promise.all([
    searchSales({ sale, sort: "date", limit: SIZE, offset: mine ? 0 : offset }),
    myNotesForSale(sale),
  ]);
  // The sale search matches by words, so keep only this sale's lots.
  const rows = lots.rows.filter((r) => r.sale_name.toLowerCase() === sale.toLowerCase());
  const byLot = new Map(notes.rows.map((n) => [String(n.lot ?? ""), n]));
  const shown = mine ? rows.filter((r) => byLot.has(String(r.hip ?? ""))) : rows;
  const first = rows[0];
  const base = `/sales/catalogs/${encodeURIComponent(sale)}`;

  return (
    <div className="mx-auto grid max-w-[900px] gap-4">
      <p className="text-[15px]"><Link href="/sales/catalogs">All sales</Link></p>
      <PageHeader title={sale} sub={first ? [saleDay(first.sale_date), first.sale_location, platformLabel(first.source_platform)].filter(Boolean).join(" · ") : "Catalog and results"} />
      <Tabs label="Lots" current={mine ? "mine" : "all"} items={[
        { key: "all", href: base, label: "All lots" },
        { key: "mine", href: `${base}?mine=1`, label: `My notes${notes.rows.length ? ` (${notes.rows.length})` : ""}` },
      ]} />
      {notes.state === "missing" && <p className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2 text-[15px]">Private notes aren&apos;t switched on yet, so notes can&apos;t be saved today. The lots still show.</p>}
      {notes.state === "error" && <p className="rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2 text-[15px]">Your notes didn&apos;t load. They&apos;re safe; try again in a minute.</p>}
      {lots.state === "error" ? <ErrorState title="This catalog can't be read right now" body="Nothing is lost. Try again in a minute." />
        : lots.state === "missing" ? <EmptyState icon="database" title="Sale catalogs aren't switched on yet" body="Lots appear once the sale records are connected." action={{ label: "See all sales", href: "/sales/catalogs" }} />
        : !rows.length ? <EmptyState icon="search" title="No lots for this sale" body="The sale company may not have published this catalog yet." action={{ label: "See all sales", href: "/sales/catalogs" }} />
        : !shown.length ? <EmptyState icon="pencil" title="No notes in this sale yet" body="Rate a lot or add a note and it shows here. Only you see your notes." action={{ label: "See all lots", href: base }} />
        : (
          <>
            <ol className="grid gap-3" aria-label={mine ? "Lots I noted" : "Lots"}>
              {shown.map((r) => {
                const n = byLot.get(String(r.hip ?? ""));
                return (
                  <li key={r.id} id={`hip-${r.hip}`} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
                    <div className="flex items-start gap-3">
                      <span className="grid h-12 min-w-12 shrink-0 place-items-center rounded-[12px] bg-soft px-2 text-[15px] font-bold num" aria-label={`Hip ${r.hip}`}>{r.hip}</span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold long-text">{r.horse}</p>
                        <p className="text-[15px] text-muted long-text">{[r.sire, r.dam].filter(Boolean).join(" x ")}</p>
                        <p className="text-[15px]">{[sexLabel(r.sex), r.foal_date ? `foaled ${r.foal_date.slice(0, 4)}` : null, r.in_foal_to ? `in foal to ${r.in_foal_to}` : null].filter(Boolean).join(" · ")}</p>
                      </div>
                      <div className="grid shrink-0 justify-items-end gap-1 text-right">
                        <SalePrice price={r.price} currency={r.currency} status={r.result_status} />
                        <OutcomeBadge status={r.result_status} price={r.price} short />
                      </div>
                    </div>
                    <p className="flex flex-wrap gap-x-3 text-[14.5px]">
                      <SourceLink url={r.source_url} platform={r.source_platform} />
                      <Link href={`/sales?q=${encodeURIComponent(r.horse)}`}>Other sales of this horse</Link>
                    </p>
                    {notes.state !== "missing" && <NoteForm sale={sale} lot={String(r.hip ?? "")} horse={r.horse} note={n?.note ?? null} rating={n?.rating ?? null} />}
                  </li>
                );
              })}
            </ol>
            {!mine && <Pager total={lots.total} offset={offset} size={SIZE} href={(o) => (o ? `${base}?offset=${o}` : base)} />}
            {rows.some((r) => r.currency && r.currency !== "USD") && <p className="text-[14.5px] text-muted">Prices are in {need(rows[0], "rows[0]").currency === "EUR" ? "euros (EUR)" : need(rows[0], "rows[0]").currency}, as the sale company published them. They&apos;re never converted.</p>}
          </>
        )}
    </div>
  );
}
