"use client";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AREAS, type AreaSlug } from "@/lib/areas";
import { Icon } from "@core/ui/icons";
import { AreaGlyph } from "./area-icon";
import { HorseOptions } from "@/components/horses/horse-options";

type H = { id: string; name: string };

function useFilterNav() {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  return (horses: string[] | null, areas: string[] | null) => {
    const q = new URLSearchParams(sp.toString());
    if (horses) { q.delete("horse"); horses.forEach((h) => q.append("horse", h)); }
    if (areas) { q.delete("area"); areas.forEach((a) => q.append("area", a)); }
    router.push(`${path}?${q}`, { scroll: false });
  };
}

const box = "h-6 w-6 shrink-0 accent-[var(--color-teal)]";
const row = "flex min-h-12 cursor-pointer items-center gap-3 rounded-[10px] px-2 text-[15.5px] hover:bg-soft";

// Laptop: checkboxes for horses and areas. Nothing ticked off means everything shows.
export function CalendarFilterPanel({ horses, selHorses, selAreas }: { horses: H[]; selHorses: string[]; selAreas: AreaSlug[] }) {
  const go = useFilterNav();
  const [more, setMore] = useState(selAreas.length > 0 && selAreas.some((a) => AREAS.findIndex((x) => x.slug === a) >= 10));
  const allH = selHorses.length === 0;
  const allA = selAreas.length === 0;
  const hOn = (id: string) => allH || selHorses.includes(id);
  const aOn = (s: AreaSlug) => allA || selAreas.includes(s);
  const toggle = <T extends string>(list: T[], all: T[], v: T): T[] => {
    const cur = list.length ? list : all;
    const next = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
    return next.length === all.length ? [] : next;
  };
  const areaSlugs = AREAS.map((a) => a.slug);
  return (
    <div className="grid grid-cols-1 content-start gap-5">
      <fieldset className="min-w-0">
        <legend className="mb-1 px-2 text-[15px] font-bold">Horses</legend>
        <label className={row}><input type="checkbox" className={box} checked={allH} onChange={() => go([], null)} />All horses</label>
        <div className="max-h-[320px] overflow-y-auto">
          {horses.map((h) => (
            <label key={h.id} className={row}>
              <input type="checkbox" className={box} checked={hOn(h.id)} onChange={() => go(toggle(selHorses, horses.map((x) => x.id), h.id), null)} />
              <span className="min-w-0 break-words" title={h.name}>{h.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="min-w-0">
        <legend className="mb-1 px-2 text-[15px] font-bold">Areas</legend>
        <label className={row}><input type="checkbox" className={box} checked={allA} onChange={() => go(null, [])} />All areas</label>
        {AREAS.slice(0, more ? 21 : 10).map((a) => (
          <label key={a.slug} className={row}>
            <input type="checkbox" className={box} checked={aOn(a.slug)} onChange={() => go(null, toggle(selAreas, areaSlugs, a.slug))} />
            <span style={{ color: a.color }}><AreaGlyph area={a.slug} size={18} /></span>
            <span className="min-w-0">{a.short}</span>
          </label>
        ))}
        <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more}
          className="mt-1 min-h-12 px-2 text-[15px] font-semibold text-teal underline underline-offset-4 hover:text-teal-dark">
          {more ? "Show fewer areas" : "Show all 21 areas"}
        </button>
      </fieldset>
    </div>
  );
}

// Phone: two drop-downs, one horse and one area.
export function CalendarFilterSelects({ horses, selHorses, selAreas }: { horses: H[]; selHorses: string[]; selAreas: AreaSlug[] }) {
  const go = useFilterNav();
  const sel = "min-h-14 w-full appearance-none rounded-[14px] border-[1.5px] border-line bg-card pl-11 pr-9 text-[16.5px] font-semibold text-ink";
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <div className="relative">
        <label htmlFor="cal-horse" className="sr-only">Horse</label>
        <Icon name="horse" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
        <select id="cal-horse" className={sel} value={selHorses.length === 1 ? selHorses[0] : ""} onChange={(e) => go(e.target.value ? [e.target.value] : [], null)}>
          <option value="">All horses</option>
          <HorseOptions horses={horses} />
        </select>
        <Icon name="chevronDown" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
      </div>
      <div className="relative">
        <label htmlFor="cal-area" className="sr-only">Area</label>
        <Icon name="filter" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
        <select id="cal-area" className={sel} value={selAreas.length === 1 ? selAreas[0] : ""} onChange={(e) => go(null, e.target.value ? [e.target.value] : [])}>
          <option value="">All areas</option>
          {AREAS.map((a) => <option key={a.slug} value={a.slug}>{a.short}</option>)}
        </select>
        <Icon name="chevronDown" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
      </div>
    </div>
  );
}
