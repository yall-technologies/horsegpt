import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { cx } from "@core/ui/cx";
import { getLang } from "@core/i18n/server";
import { Icon } from "@core/ui/icons";
import type { PickRow } from "../data/races";
import { hitsOf, type Finish } from "../domain/hits";
import { pickWordEs } from "../domain/pick-words";

export type PickLineProps = { pick: PickRow; names: Map<string, string>; finish: Finish | null; name?: string; handle?: string | null; points?: number | null };

/** One member's pick. With a finish it ticks what came in. */
export async function PickLine({ pick: p, names, finish, name, handle, points }: PickLineProps) {
  const horse = (id: string | null) => (id ? names.get(id) ?? null : null);
  const hits = finish ? hitsOf({ win: p.win_entry, place: p.place_entry, show: p.show_entry, exactaFirst: p.exacta_first, exactaSecond: p.exacta_second }, finish) : null;
  const es = (await getLang()) === "es", gone = es ? "Un caballo que ya no está en la lista" : "A horse no longer listed";
  const parts: [string, string | null, boolean | undefined][] = [
    ["Win", horse(p.win_entry), hits?.win], ["Place", horse(p.place_entry), hits?.place], ["Show", horse(p.show_entry), hits?.show],
    ["Exacta", p.exacta_first ? `${horse(p.exacta_first) ?? gone}${es ? ", luego" : " then"} ${horse(p.exacta_second) ?? gone}` : null, hits?.exacta],
  ];
  const who = name ?? p.who ?? "Member";
  return (
    <div className={cx("rounded-[14px] border p-3.5", p.is_me ? "border-teal bg-teal-soft" : "border-line bg-card")}>
      <p className="flex flex-wrap items-center gap-2 font-semibold">
        {handle && !p.is_me ? <Link href={`/members/${handle}`} className="inline-flex min-h-12 items-center underline long-text">{who}</Link> : <span className="long-text">{who}</span>}
        {p.is_me && <Badge tone="teal">You</Badge>}
        {typeof points === "number" && <Badge tone={points ? "ok" : "neutral"}>{points} {points === 1 ? "point" : "points"}</Badge>}
      </p>
      <ul className="mt-1 grid gap-0.5 text-[15px]">
        {parts.filter(([, v]) => v).map(([k, v, hit]) => (
          <li key={k} className="long-text"><span className="text-muted" data-no-translate>{`${(es && pickWordEs(k)) || k}:`}</span> {v}{hit && <><Icon name="check" className="ml-1 inline text-ok" /><span className="sr-only"> (came in)</span></>}</li>
        ))}
      </ul>
      {p.note && <p className="mt-1 text-[15px] long-text">&ldquo;{p.note}&rdquo;</p>}
    </div>
  );
}
