import Link from "next/link";
import { dateRange, isKind, KIND_LABEL, money, statusWords } from "@/lib/events-core";
import { fixedStatusTag } from "@/lib/event-status";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";
import type { Found } from "../data/find";
import { SaveButton } from "./save-button";

export const kindLabel = (k: string) => (isKind(k) ? KIND_LABEL[k] : k);
export const placeOf = (e: { venue: string | null; city: string | null; state: string | null }) =>
  [e.venue, [e.city, e.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ") || "Place not posted";
export const tagOf = (e: Found, now: Date) => fixedStatusTag(e.status_tag, { startsOn: e.starts_on, endsOn: e.ends_on }, now);

/** One event in any list: when, where, how far, how much is added, and where it can be entered. */
export function EventCard({ e, now, friends }: { e: Found; now: Date; friends?: string[] }) {
  const s = statusWords(tagOf(e, now));
  const facts = [e.miles != null && `${Math.round(e.miles)} mi away`, e.added_money_cents > 0 && `${money(e.added_money_cents)} added`, e.classes > 0 && `${e.classes} ${e.classes === 1 ? "class" : "classes"}`].filter(Boolean);
  return (
    <li className="relative flex items-start gap-2 rounded-[16px] border border-line bg-card p-4 hover:bg-soft">
      <div className="grid min-w-0 flex-1 gap-1.5">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={s.tone}>{s.label}</Badge>
          <Badge>{kindLabel(e.kind)}</Badge>
          {e.entered && <Badge tone="ok"><Icon name="check" size={14} />You&apos;re entered</Badge>}
        </div>
        <h3 className="text-[18px] long-text"><Link href={`/events/${e.slug}`} className="no-underline after:absolute after:inset-0">{e.name}</Link></h3>
        <p className="text-[15.5px] font-semibold num">{dateRange(e.starts_on, e.ends_on)}</p>
        <p className="text-[15px] text-muted">{placeOf(e)}</p>
        {facts.length > 0 && <p className="text-[15px] num">{facts.join(" · ")}</p>}
        {friends && friends.length > 0 && <p className="flex items-center gap-1.5 text-[15px]"><Icon name="profiles" size={16} className="text-teal" />{friends.join(", ")} going</p>}
        {e.source_name && <p className="text-[14px] text-muted">Listed by {e.source_name}</p>}
      </div>
      <SaveButton eventId={e.id} slug={e.slug} name={e.name} saved={e.saved} />
    </li>
  );
}

export function EventCards({ id, title, sub, rows, now, friends, more }: {
  id: string; title: string; sub?: string; rows: Found[]; now: Date; friends?: Map<string, string[]>; more?: { href: string; label: string };
}) {
  if (!rows.length) return null;
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <div className="flex flex-wrap items-baseline gap-x-4">
        <h2 id={id}>{title}</h2>
        {more && <Link href={more.href} className="inline-flex min-h-11 items-center font-semibold text-teal-dark underline underline-offset-4">{more.label}</Link>}
        {sub && <p className="basis-full text-[15px] text-muted">{sub}</p>}
      </div>
      <ul className="grid gap-3 md:grid-cols-2">{rows.map((e) => <EventCard key={e.id} e={e} now={now} friends={friends?.get(e.id)} />)}</ul>
    </section>
  );
}
