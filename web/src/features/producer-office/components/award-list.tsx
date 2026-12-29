import type { ReactNode } from "react";
import { awards, type Award, type AwardScope } from "../data/award-read";
import { cardClass } from "./section";

export function AwardCard({ a, children }: { a: Award; children?: ReactNode }) {
  return (
    <div className={cardClass}>
      <p className="text-[14px] text-muted">{a.kind}</p>
      <p className="font-semibold long-text">{a.title}</p>
      <p className="long-text">{[a.winner_name, a.winner_horse === a.winner_name ? null : a.winner_horse].filter(Boolean).join(" on ")}</p>
      {a.event_sponsors && <p className="text-[15px]"><span>Given by</span> {a.event_sponsors.name}</p>}
      {a.note && <p className="text-[15px] long-text">{a.note}</p>}
      {children}
    </div>
  );
}

/** For public pages: the awards of an event or a series. Shows nothing when there are none. */
export async function AwardsList(scope: AwardScope) {
  const r = await awards(scope);
  if (!r.rows.length) return null;
  return (
    <section aria-labelledby="awards-h" className="grid gap-3">
      <h2 id="awards-h">Awards</h2>
      <ul className="grid gap-2 md:grid-cols-2">{r.rows.map((a) => <li key={a.id}><AwardCard a={a} /></li>)}</ul>
    </section>
  );
}
