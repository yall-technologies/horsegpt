import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@core/ui/badge";
import { Photo } from "@core/ui/photo";
import type { BizTerms } from "../data/terms";
import type { Visit } from "../domain/types";
import { dayText } from "../domain/words";
import { Row } from "./frame";

/** The answers in the order the form asks them. */
function inOrder(v: Visit, terms: BizTerms): [string, string][] {
  const asked = terms.of("workbook").find((t) => t.key === v.kind)?.fields ?? [], place = (k: string) => (asked.includes(k) ? asked.indexOf(k) : asked.length);
  return Object.entries(v.answers).sort(([a], [b]) => place(a) - place(b));
}
/** One visit written up: what was done, what was seen, when to come back. */
export function VisitCard({ v, links, terms, business, children }: { v: Visit; links: Record<string, string>; terms: BizTerms; business: boolean; children?: ReactNode }) {
  return (
    <Row>
      <div className="flex flex-wrap items-center gap-2"><strong className="min-w-0 flex-1 text-[18px] long-text">{v.horse_name}</strong><Badge>{terms.label("workbook", v.kind)}</Badge>{business && <Badge tone={v.shared_at ? "ok" : "neutral"}>{v.kept_at ? "In their records" : v.shared_at ? "Shared" : "Only you"}</Badge>}</div>
      <p className="text-[15px] text-muted">{dayText(v.visit_on)}{!business && <> · <Link href={`/profiles/${v.slug}`}>{v.business}</Link></>}</p>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2">{inOrder(v, terms).map(([k, x]) => <div key={k}><dt className="text-[14.5px] font-semibold text-muted">{k}</dt><dd className="whitespace-pre-wrap long-text">{x}</dd></div>)}</dl>
      {v.photos.length > 0 && <ul className="flex gap-2 overflow-x-auto">{v.photos.map((p, i) => <li key={p}><a href={links[p]} target="_blank" rel="noopener noreferrer"><Photo src={links[p]} alt={`Photo ${i + 1} from this visit`} className="h-[120px] w-[150px] rounded-[12px] border border-line object-cover" /></a></li>)}</ul>}
      {v.next_on && <p className="font-semibold">Next visit {dayText(v.next_on)}</p>}
      {children}
    </Row>
  );
}
