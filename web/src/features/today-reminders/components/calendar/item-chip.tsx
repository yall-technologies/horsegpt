import Link from "next/link";
import { AreaGlyph, areaStyle } from "@/components/care/area-icon";
import { AREA_BY_SLUG } from "@/lib/areas";
import { timeIn } from "@/lib/care-dates";
import type { Occurrence } from "../../data/calendar-types";
import { itemHref } from "../../domain/item-href";
import { whoFor } from "../due-list";

/** One date in a month or week box: a tap opens it. */
export function ItemChip({ o, names, tz }: { o: Occurrence; names: Map<string, string>; tz?: string }) {
  const a = AREA_BY_SLUG[o.area];
  const who = o.animalIds.length ? whoFor(o, names) : o.animalId ? names.get(o.animalId) : null;
  return (
    <li style={areaStyle(o.area)} title={`${a.short}: ${o.title}${who ? ` · ${who}` : ""}`}>
      <Link href={itemHref(o.id, o.occursAt)} className="flex items-start gap-1 rounded-[6px] border-l-[3px] border-[var(--ac)] bg-[color-mix(in_srgb,var(--ac)_9%,var(--color-card))] px-1.5 py-1 text-[13px] leading-[1.25] text-ink no-underline hover:text-ink hover:brightness-95">
      <AreaGlyph area={o.area} size={14} className="mt-[1px] text-[var(--ac)]" />
      <span className="line-clamp-2 min-w-0 break-words">
        <span className="sr-only">{a.short}: </span>
        {tz && !o.allDay && <span className="num font-semibold">{timeIn(o.startsAt, tz)} </span>}
        {o.title}{who ? ` · ${who}` : ""}
      </span>
      </Link>
    </li>
  );
}
