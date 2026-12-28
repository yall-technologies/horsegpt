import Link from "next/link";
import { Photo } from "@core/ui/photo";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { lengthText, priceText } from "@/lib/booking-core";
import type { BizTerms } from "../data/terms";
import type { BizPage } from "../domain/types";
import { dayText, rateText } from "../domain/words";
import { Part, Row } from "./frame";

/** What it does and what it costs, with a way to book each one that takes bookings. */
export function ServicesPart({ p, terms }: { p: BizPage; terms: BizTerms }) {
  const linked = new Set(p.services.map((s) => s.offer_id));
  const loose = p.offers.filter((o) => !linked.has(o.id));
  if (!p.services.length && !loose.length) return null;
  return (
    <Part id="services" title="Services and prices" sub="You pay the business directly.">
      <ul className="grid gap-2">
        {p.services.map((s) => (
          <Row key={s.id} className="sm:grid-cols-[1fr_auto] sm:items-center">
            <div className="min-w-0"><p className="font-semibold long-text">{s.name}</p>{s.details && <p className="text-[15px] text-muted long-text">{s.details}</p>}</div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="num font-semibold">{rateText(s, (k) => terms.label("unit", k)) ?? "Ask for a price"}</span>
              {s.offer_id && !p.runs && <ButtonLink href={`/book/${s.offer_id}`} size="sm" icon="calendar" aria-label={`Book ${s.name}`}>Book</ButtonLink>}
            </div>
          </Row>
        ))}
        {loose.map((o) => (
          <Row key={o.id} className="sm:grid-cols-[1fr_auto] sm:items-center">
            <p className="font-semibold long-text">{o.title}<span className="block text-[15px] font-normal text-muted">{lengthText(o.minutes)}</span></p>
            <div className="flex flex-wrap items-center gap-3"><span className="num font-semibold">{priceText(o.price_cents) ?? "Ask for a price"}</span>{!p.runs && <ButtonLink href={`/book/${o.id}`} size="sm" icon="calendar" aria-label={`Book ${o.title}`}>Book</ButtonLink>}</div>
          </Row>
        ))}
      </ul>
    </Part>
  );
}

export function PhotosPart({ p }: { p: BizPage }) {
  if (!p.photos.length) return null;
  return (
    <Part id="photos" title="Photos">
      <ul className="flex snap-x gap-2 overflow-x-auto pb-2" aria-label="Photos of their work">
        {p.photos.map((x) => (
          <li key={x.id} className="w-[240px] shrink-0 snap-start">
            <a href={x.url} target="_blank" rel="noopener noreferrer"><Photo src={x.url} alt={x.caption ?? "Photo from this business"} className="h-[180px] w-[240px] rounded-[14px] border border-line object-cover" /></a>
            {x.caption && <p className="mt-1 text-[14.5px] text-muted long-text">{x.caption}</p>}
          </li>
        ))}
      </ul>
    </Part>
  );
}

export function DealsPart({ p }: { p: BizPage }) {
  if (!p.deals.length) return null;
  return (
    <Part id="deals" title="Deals">
      <ul className="grid gap-2">{p.deals.map((d) => <Row key={d.id} className="border-gold-line bg-gold-soft"><p className="font-semibold long-text">{d.title}</p>{d.details && <p className="long-text">{d.details}</p>}<p className="text-[14.5px]">Good through {dayText(d.ends_on)}</p></Row>)}</ul>
    </Part>
  );
}

export function TravelPart({ p, quotes }: { p: BizPage; quotes: boolean }) {
  if (!p.days.length) return null;
  return (
    <Part id="travel" title="Where they'll be" sub="Ask for a spot on a day they're already near you.">
      <ul className="grid gap-2">
        {p.days.map((d) => {
          const left = d.spots === null ? null : Math.max(0, d.spots - d.asked);
          return (
            <Row key={d.id} className="sm:grid-cols-[1fr_auto] sm:items-center">
              <div><p className="font-semibold">{dayText(d.day)}</p><p className="long-text">{[d.area, d.state].filter(Boolean).join(", ")}</p>{d.note && <p className="text-[15px] text-muted long-text">{d.note}</p>}</div>
              <div className="flex flex-wrap items-center gap-3">
                {left !== null && <Badge tone={left ? "ok" : "neutral"}>{left ? `${left} ${left === 1 ? "spot" : "spots"} left` : "Full"}</Badge>}
                {quotes && !p.runs && left !== 0 && p.takes_quotes && <ButtonLink href={`/directory/ask?page=${p.id}&day=${d.id}`} size="sm">Ask for a spot</ButtonLink>}
              </div>
            </Row>
          );
        })}
      </ul>
      {p.runs && <Link href={`/directory/pro/${p.id}/page#travel`} className="inline-flex min-h-12 items-center font-semibold">Change these days</Link>}
    </Part>
  );
}
