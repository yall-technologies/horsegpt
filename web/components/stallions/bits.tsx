import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";
import { buttonClass } from "@core/ui/button";
import { Photo } from "@core/ui/photo";
import { bookingNote, placesWords } from "@features/breeding-stallions";
import { centsLabel, methodLabel, priceBars, stallionHref, usd } from "@/lib/incentives";
import type { Card, PriceStat } from "@/lib/data/stallions";

// Shared pieces for the stallion directory and incentive screens.

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <p><Link href={href} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />{children}</Link></p>;
}

/** Source link placed after an outside figure. Opens in a new tab. */
export function SourceLink({ href, label = "Source" }: { href: string | null | undefined; label?: string }) {
  if (!href || !/^https?:\/\//.test(href)) return <span className="text-muted">{label}: not listed</span>;
  let host = "";
  try { host = new URL(href).hostname.replace(/^www\./, ""); } catch { /* keep blank */ }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 underline">
      {label}{host ? ` (${host})` : ""}<span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** One stallion in the directory: the whole card opens his page. */
export function StallionCardLink({ c, photo, href }: { c: Card; photo?: string; href?: string }) {
  const m = c.member;
  const fee = m?.fee_cents != null ? `${centsLabel(m.fee_cents)}${m.fee_year ? ` for ${m.fee_year}` : ""}` : null;
  const note = m ? bookingNote(m) : null;
  return (
    <Link href={href ?? stallionHref(c.name)} className="flex min-h-16 items-start gap-3 rounded-[14px] border border-line bg-card px-4 py-3.5 text-ink no-underline hover:bg-side hover:text-ink">
      <Photo src={photo} alt="" className="h-16 w-16 shrink-0 rounded-[10px] object-cover sm:h-20 sm:w-20" />
      <span className="grid min-w-0 flex-1 gap-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[17px] font-semibold long-text">{c.name}</span>
          {m && <Badge tone="teal">Standing with a member</Badge>}
          {note && <Badge tone="warn">{note}</Badge>}
        </span>
        <span className="text-[15px] text-muted num">
          {c.programCount ? `${c.programCount} incentive ${c.programCount === 1 ? "program" : "programs"}` : "No incentive programs listed"}
          {c.years ? ` · ${c.years.replace("-", "–")}` : ""}
        </span>
        {c.programs.length > 0 && <span className="text-[15px] long-text">{c.programs.slice(0, 3).join(", ")}{c.programs.length > 3 ? ` and ${c.programs.length - 3} more` : ""}</span>}
        {m && (
          <span className="text-[15px] num">
            {fee ? <>Fee <span className="font-semibold">{fee}</span></> : "Fee on request"}
            {m.methods?.length ? ` · ${m.methods.map(methodLabel).join(", ")}` : ""}
            {m.state ? ` · ${m.state}` : ""}
          </span>
        )}
        {m && !note && placesWords(m.places_left) && <span className="text-[15px] num">{placesWords(m.places_left)}</span>}
        {m?.live_foal && <span className="text-[15px]">Live foal guarantee</span>}
      </span>
      <Icon name="chevronRight" className="mt-1 shrink-0 text-muted" />
    </Link>
  );
}

/** Previous / next page links for a GET-filtered list. */
export function Pager({ page, pages, href }: { page: number; pages: number; href: (p: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-2">
      {page > 1 ? <Link href={href(page - 1)} className={buttonClass("secondary", "sm")}><Icon name="chevronLeft" size={18} />Previous</Link> : <span />}
      <span className="text-[15px] text-muted num">Page {page} of {pages}</span>
      {page < pages ? <Link href={href(page + 1)} className={buttonClass("secondary", "sm")}>Next<Icon name="chevronRight" size={18} /></Link> : <span />}
    </nav>
  );
}

const money = (n: number | null) => (n == null ? "–" : usd(n));

/** Offspring sale prices by year: a simple bar chart of the median, with the full numbers in a table under it. */
export function PriceStats({ rows, caption }: { rows: PriceStat[]; caption: string }) {
  const bars = priceBars(rows);
  return (
    <figure className="grid gap-3">
      <figcaption className="text-[15px] text-muted">{caption}</figcaption>
      <div aria-hidden="true" className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
        <p className="text-[14px] font-semibold text-muted">Median price by year</p>
        {bars.map((b) => (
          <div key={b.year} className="grid grid-cols-[44px_1fr] items-center gap-3 text-[15px] md:grid-cols-[52px_1fr]">
            <span className="num text-muted">{b.year}</span>
            <span className="flex items-center gap-2">
              <span className="h-5 rounded-[4px] bg-teal" style={{ width: `${Math.max(b.pct, b.median_price ? 2 : 0) * 0.7}%` }} />
              <span className="whitespace-nowrap font-semibold num">{b.median_price ? usd(b.median_price) : "None sold"}</span>
            </span>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto rounded-[14px] border border-line" tabIndex={0} role="region" aria-label="Offspring sale prices by year">
        <table className="w-full min-w-[520px] border-collapse text-left text-[15px]">
          <thead className="bg-side">
            <tr>
              {["Year", "Sold", "Not sold (RNO)", "Median", "Average", "Top"].map((h) => <th key={h} scope="col" className="px-3 py-2 font-semibold">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {bars.map((b) => (
              <tr key={b.year} className="border-t border-line">
                <th scope="row" className="px-3 py-2 font-semibold num">{b.year}</th>
                <td className="px-3 py-2 num">{b.sold ?? 0}</td>
                <td className="px-3 py-2 num">{b.rno ?? 0}</td>
                <td className="px-3 py-2 num">{money(b.median_price)}</td>
                <td className="px-3 py-2 num">{money(b.avg_price)}</td>
                <td className="px-3 py-2 num">{money(b.top_price)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
