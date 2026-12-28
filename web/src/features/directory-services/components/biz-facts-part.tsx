import type { ReactNode } from "react";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { mailHref, smsHref, telHref } from "@/lib/directory-core";
import { hoursText } from "@/lib/booking-core";
import type { BizTerms } from "../data/terms";
import type { BizPage } from "../domain/types";
import { dayText, placeText } from "../domain/words";
import { Part } from "./frame";
import { TapLink } from "./tap-link";

const Fact = ({ name, children }: { name: string; children: ReactNode }) => <div className="grid gap-x-3 sm:grid-cols-[9rem_1fr]"><dt className="text-muted">{name}</dt><dd className="long-text">{children}</dd></div>;
const mapHref = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

/** Call, text, email and find them. Only what the business chose to show. */
export function ContactRow({ p }: { p: BizPage }) {
  const [call, text, mail] = [p.phone && telHref(p.phone), p.phone && smsHref(p.phone), p.email && mailHref(p.email)];
  if (!call && !mail && !p.address) return null;
  return (
    <nav aria-label="Contact them" className="flex flex-wrap gap-2">
      {call && <TapLink page={p.id} what="call" href={call}>Call</TapLink>}
      {text && <TapLink page={p.id} what="text" href={text}>Text</TapLink>}
      {mail && <TapLink page={p.id} what="email" href={mail}>Email</TapLink>}
      {p.address && <TapLink page={p.id} what="directions" href={mapHref(p.address)}>Directions</TapLink>}
    </nav>
  );
}

export function FactsPart({ p, terms }: { p: BizPage; terms: BizTerms }) {
  const names = (list: "category" | "tag" | "pay", keys: string[]) => keys.map((k) => terms.label(list, k));
  const area = [p.area_miles ? `Within ${p.area_miles} miles` : null, p.area_note].filter(Boolean).join(". ");
  const facts: [string, ReactNode][] = [
    ["Taking clients", p.accepting_note], ["Kind", names("category", p.categories).join(", ")], ["Comes to you", p.comes_to_you ? area || "Yes" : null],
    ["Hours", p.hours.length ? hoursText(p.hours) : null], ["Good to know", p.hours_note], ["Phone", p.phone], ["Email", p.email], ["Address", p.address], ["Pay with", names("pay", p.pays).join(", ")], ["In business since", p.since_year],
  ];
  const shown = facts.filter(([, v]) => v);
  if (!shown.length && !p.tags.length && !p.papers.length && !p.places.length) return null;
  return (
    <Part id="facts" title="Good to know">
      <Card className="grid gap-4">
        {p.tags.length > 0 && <ul className="flex flex-wrap gap-2" aria-label="What they're known for">{names("tag", p.tags).map((t) => <li key={t}><Badge>{t}</Badge></li>)}</ul>}
        {shown.length > 0 && <dl className="grid gap-2 text-[16px]">{shown.map(([k, v]) => <Fact key={k} name={k}>{v}</Fact>)}</dl>}
        {p.places.length > 0 && <div><h3>Places</h3><ul className="mt-1 grid gap-2">{p.places.map((x) => <li key={x.id}><strong>{x.label}</strong><span className="block text-[15px] text-muted long-text">{[x.address, placeText(x), x.phone].filter(Boolean).join(" · ")}</span></li>)}</ul></div>}
        {p.papers.length > 0 && (
          <div>
            <h3>Licenses and papers</h3>
            <ul className="mt-1 grid gap-2">{p.papers.map((x) => <li key={x.id} className="flex flex-wrap items-center gap-2"><span className="long-text">{x.name}{x.issuer ? `, ${x.issuer}` : ""}</span>{x.checked ? <Badge tone="ok">Checked by HorseGPT</Badge> : <Badge>Said by the business</Badge>}{x.runs_out && <span className="text-[14.5px] text-muted">Good through {dayText(x.runs_out)}</span>}</li>)}</ul>
          </div>
        )}
      </Card>
    </Part>
  );
}
