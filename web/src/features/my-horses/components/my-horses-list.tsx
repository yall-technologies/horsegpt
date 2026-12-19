"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "@core/ui";

import { need } from "@core/data/need";
import { useOnHydrated } from "@core/ui/use-on-hydrated";
import { useOnline } from "./use-online";
import { LIST_FILTER_AFTER, LIST_JUMP_AFTER, RECENT_HORSES } from "../config/limits";
// 1.49: with 35+ horses, search alone is too slow. Your horses list now has: a type-to-filter box (instant, matches
// registered or barn name), a star on each horse (Starred show first), "Most used" (the horses you open most from
// here), and an A–Z jump bar. Stars and use counts are kept on this phone or computer (localStorage); syncing them
// across devices needs a database column, which waits on Kinnon's yes.
export type MyHorseRow = { id: string; href: string; name: string; callName: string | null; details: string; past?: boolean };

const FAV = "hg.horses.starred";
const USE = "hg.horses.used";
const COPY = "hg.horses.list";
const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
const letterOf = (s: string) => { const c = s.trim().charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : "#"; };

export function MyHorsesList({ rows: all }: { rows: MyHorseRow[] }) {
  // 2.26: sold horses leave the main list but stay in your records under "Past and sold".
  const rows = useMemo(() => all.filter((h) => !h.past), [all]);
  const past = useMemo(() => all.filter((h) => h.past).sort((a, b) => a.name.localeCompare(b.name)), [all]);
  const [q, setQ] = useState("");
  const [fav, setFav] = useState<string[]>([]);
  const [used, setUsed] = useState<Record<string, number>>({});
  // Read after hydration so the server render and the first client render match.
  const online = useOnline();
  const [savedAt, setSavedAt] = useState<string | null>(null);
  useOnHydrated(() => {
    setFav(read<string[]>(FAV, [])); setUsed(read<Record<string, number>>(USE, {}));
    // S01 state 5: keep the list on the phone so it opens with no signal.
    const at = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    try { localStorage.setItem(COPY, JSON.stringify({ at, rows: all })); } catch {}
    setSavedAt(at);
  });

  const toggle = (id: string) => setFav((f) => {
    const next = f.includes(id) ? f.filter((x) => x !== id) : [...f, id];
    try { localStorage.setItem(FAV, JSON.stringify(next)); } catch {}
    return next;
  });
  const opened = (id: string) => {
    const next = { ...read<Record<string, number>>(USE, {}), [id]: (used[id] ?? 0) + 1 };
    try { localStorage.setItem(USE, JSON.stringify(next)); } catch {}
  };

  const az = useMemo(() => [...rows].sort((a, b) => a.name.localeCompare(b.name)), [rows]);
  const want = norm(q);
  const shown = want ? az.filter((h) => [h.name, h.callName].some((n) => n && norm(n).includes(want))) : az;
  const starred = want ? [] : az.filter((h) => fav.includes(h.id));
  const most = want ? [] : az.filter((h) => !fav.includes(h.id) && (used[h.id] ?? 0) > 0)
    .sort((a, b) => (used[b.id] ?? 0) - (used[a.id] ?? 0)).slice(0, RECENT_HORSES);
  const letters = Array.from(new Set(shown.map((h) => letterOf(h.name))));
  const jump = !want && rows.length > LIST_JUMP_AFTER;

  const card = (h: MyHorseRow, anchor?: string) => (
    <li key={(anchor ?? "") + h.id} id={anchor} className="flex items-stretch gap-2 scroll-mt-24">
      <Link href={h.href} onClick={() => opened(h.id)}
        className="flex min-h-[72px] min-w-0 flex-1 items-center gap-3 rounded-[16px] border border-line bg-card p-3 text-ink no-underline hover:bg-side hover:text-ink">
        <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-[12px] border-[1.5px] border-dashed border-gold-line text-muted">
          <Icon name="horse" size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold long-text">{h.name}{h.callName && <span className="font-semibold text-muted"> &ldquo;{h.callName}&rdquo;</span>}</span>
          <span className="block text-[15px] text-muted long-text">{h.details || "No details yet"}</span>
        </span>
      </Link>
      <button type="button" onClick={() => toggle(h.id)} aria-pressed={fav.includes(h.id)}
        aria-label={fav.includes(h.id) ? `Unstar ${h.name}` : `Star ${h.name}`}
        className={`grid w-14 shrink-0 place-items-center rounded-[16px] border border-line bg-card text-[22px] ${fav.includes(h.id) ? "text-gold-ink" : "text-muted"}`}>
        {fav.includes(h.id) ? "★" : "☆"}
      </button>
    </li>
  );

  return (
    <div className="grid gap-4">
      {!online && <p role="status" className="notice">Saved {savedAt ?? "on this phone"}. Waiting for signal. Horses you add now show &ldquo;Waiting to send&rdquo;.</p>}
      {rows.length > LIST_FILTER_AFTER && (
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find one of your horses"
            placeholder={`Find in your ${rows.length} horses (name or barn name)`} autoComplete="off"
            className="input min-h-14 pl-12 text-[17px] md:min-h-12 md:text-base" />
        </div>
      )}
      {starred.length > 0 && (
        <section aria-label="Starred horses" className="grid gap-2">
          <h3 className="text-[15px] font-semibold text-muted">Starred</h3>
          <ul className="grid gap-2 md:grid-cols-2">{starred.map((h) => card(h, undefined))}</ul>
        </section>
      )}
      {most.length > 0 && (
        <section aria-label="Most used horses" className="grid gap-2">
          <h3 className="text-[15px] font-semibold text-muted">Most used</h3>
          <ul className="grid gap-2 md:grid-cols-2">{most.map((h) => card(h, undefined))}</ul>
        </section>
      )}
      {jump && (
        <nav aria-label="Jump to letter" className="sticky top-0 z-10 -mx-1 flex gap-1 overflow-x-auto bg-paper px-1 py-2">
          {letters.map((l) => (
            <a key={l} href={`#horses-${l}`} className="grid min-h-11 min-w-11 place-items-center rounded-[10px] border border-line bg-card font-semibold no-underline">{l}</a>
          ))}
        </nav>
      )}
      <section aria-label="All your horses, A to Z" className="grid gap-2">
        {(starred.length > 0 || most.length > 0) && <h3 className="text-[15px] font-semibold text-muted">All {rows.length}, A–Z</h3>}
        {shown.length === 0 ? <p className="text-muted">None of your horses match &ldquo;{q}&rdquo;.</p> : (
          <ul className="grid gap-2 md:grid-cols-2">
            {shown.map((h, i) => { const l = letterOf(h.name); const a = jump && (i === 0 || letterOf(need(shown[i - 1], "shown[i - 1]").name) !== l) ? `horses-${l}` : undefined; return card(h, a); })}
          </ul>
        )}
      </section>
      {past.length > 0 && (
        <details className="rounded-[14px] border border-line bg-side">
          <summary className="flex min-h-12 cursor-pointer items-center px-3.5 font-semibold">Past and sold ({past.length})</summary>
          <ul className="grid gap-2 p-3 md:grid-cols-2">{past.map((h) => card(h, undefined))}</ul>
        </details>
      )}
    </div>
  );
}
