"use client";
import { useMemo, useRef, useState } from "react";
import { Icon } from "@core/ui";
import { useOnHydrated } from "@core/ui/use-on-hydrated";
import { callName, letterOf, matches, readBack, type PickRow } from "../domain/pick-words";
import { useListen } from "./use-listen";

const FAV = "hg.horses.starred";
const RECENT = "hg.horses.picked";
const COPY = "hg.horses.picker";
// Spec S02: the last 10 horses picked anywhere in HorseGPT.
const RECENT_PICKS = 10;
const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const save = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* phone storage full: picking still works */ } };

type Props = { rows: PickRow[]; name: string; label: string; multiple?: boolean; most?: number; initial?: string[]; addHref?: string };

// S02 horse picker: a sheet with search (type or say), Favorites, Recent, then A to Z with a letter rail. Picks go in
// hidden inputs named `name`, so any form can use it. Works from the phone's own copy with no signal.
export function HorsePicker({ rows: given, name, label, multiple = false, most, initial = [], addHref = "/horses?add=1" }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, setRows] = useState<PickRow[]>(given);
  const [fromPhone, setFromPhone] = useState(false);
  const [q, setQ] = useState("");
  const [fav, setFav] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const known = new Set(given.map((r) => r.id));
  const gone = initial.filter((id) => given.length > 0 && !known.has(id));
  const [picked, setPicked] = useState<string[]>(initial.filter((id) => known.has(id) || given.length === 0));
  const { listen, error: micError } = useListen();
  useOnHydrated(() => {
    setFav(read<string[]>(FAV, [])); setRecent(read<string[]>(RECENT, []));
    if (given.length) save(COPY, given); else { const copy = read<PickRow[]>(COPY, []); if (copy.length) { setRows(copy); setFromPhone(true); } }
  });
  const by = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);
  const shown = rows.filter((r) => matches(r, q));
  const letters = Array.from(new Set(shown.map((r) => letterOf(r.name))));
  const pickedRows = picked.map((id) => by.get(id)).filter((r): r is PickRow => Boolean(r));
  const toggle = (id: string) => setPicked((p) => p.includes(id) ? p.filter((x) => x !== id) : multiple ? (most && p.length >= most ? p : [...p, id]) : [id]);
  const star = (id: string) => setFav((f) => { const n = f.includes(id) ? f.filter((x) => x !== id) : [...f, id]; save(FAV, n); return n; });
  const done = () => { const r = [...picked, ...recent.filter((x) => !picked.includes(x))].slice(0, RECENT_PICKS); setRecent(r); save(RECENT, r); dialog.current?.close(); };
  const item = (r: PickRow, where: string, anchor?: string) => (
    <li key={`${where}-${r.id}`} id={anchor} className="flex items-center gap-2">
      <button type="button" aria-pressed={picked.includes(r.id)} onClick={() => toggle(r.id)}
        className={`flex min-h-12 flex-1 items-center gap-3 rounded-[12px] border px-3 text-left ${picked.includes(r.id) ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
        {picked.includes(r.id) && <Icon name="check" size={18} />}<span className="grid"><span className="font-semibold">{callName(r)}</span><span className="text-[14px] text-muted">{r.barnName ? `${r.name} · ` : ""}{r.details}</span></span>
      </button>
      <button type="button" onClick={() => star(r.id)} aria-pressed={fav.includes(r.id)} aria-label={`${fav.includes(r.id) ? "Unstar" : "Star"} ${callName(r)}`} className="grid h-12 w-12 place-items-center rounded-[12px] border border-line bg-card">
        <span aria-hidden="true">{fav.includes(r.id) ? "★" : "☆"}</span></button>
    </li>
  );
  const favRows = rows.filter((r) => fav.includes(r.id) && matches(r, q));
  const recentRows = recent.map((id) => by.get(id)).filter((r): r is PickRow => Boolean(r) && matches(r as PickRow, q)).slice(0, RECENT_PICKS);
  return (
    <div className="grid gap-2">
      {picked.map((id) => <input key={id} type="hidden" name={name} value={id} />)}
      <button type="button" className="btn btn-secondary min-h-12 justify-self-start" onClick={() => dialog.current?.showModal()}>{label}{picked.length ? ` (${picked.length})` : ""}</button>
      {pickedRows.length > 0 && <p className="text-[15px]">{readBack(pickedRows)}</p>}
      {gone.length > 0 && <p role="status" className="notice">{gone.length === 1 ? "One horse is" : `${gone.length} horses are`} no longer shared with you, so {gone.length === 1 ? "it was" : "they were"} unpicked.</p>}
      <dialog ref={dialog} aria-label={label} className="m-0 mt-auto max-h-[90vh] w-full max-w-none rounded-t-[20px] bg-page p-4 sm:m-auto sm:max-w-[560px] sm:rounded-[20px]">
        <div className="grid gap-3">
          <div className="flex items-end gap-2">
            <div className="grid flex-1 gap-1"><label htmlFor={`${name}-q`} className="font-semibold">Find a horse</label>
              <input id={`${name}-q`} value={q} onChange={(e) => setQ(e.target.value)} className="input min-h-12" autoComplete="off" /></div>
            <button type="button" className="btn btn-secondary min-h-12" onClick={() => listen(setQ)} aria-label="Say a horse's name"><Icon name="mic" size={20} /></button>
          </div>
          {micError && <p role="alert" className="text-[14.5px]">{micError}</p>}
          {fromPhone && <p role="status" className="notice">Searching horses saved on this phone.</p>}
          {rows.length === 0 ? <div className="grid gap-2"><p>No horses to pick yet.</p><a href={addHref} className="btn btn-primary min-h-12 justify-self-start">Add horse</a></div> : (
            <div className="grid max-h-[55vh] gap-3 overflow-y-auto">
              {favRows.length > 0 && <section aria-label="Favorites"><h3 className="text-[15px] text-muted">Favorites</h3><ul className="grid gap-2">{favRows.map((r) => item(r, "f"))}</ul></section>}
              {recentRows.length > 0 && <section aria-label="Recent"><h3 className="text-[15px] text-muted">Recent</h3><ul className="grid gap-2">{recentRows.map((r) => item(r, "r"))}</ul></section>}
              {letters.length > 1 && <nav aria-label="Jump to letter" className="flex flex-wrap gap-1">{letters.map((l) => <a key={l} href={`#${name}-l-${l}`} className="grid h-11 min-w-11 place-items-center rounded-[10px] border border-line bg-card px-2 font-semibold no-underline">{l}</a>)}</nav>}
              <section aria-label="All horses"><ul className="grid gap-2">{shown.map((r, i) => item(r, "a", i === 0 || letterOf(shown[i - 1]!.name) !== letterOf(r.name) ? `${name}-l-${letterOf(r.name)}` : undefined))}</ul></section>
            </div>
          )}
          <button type="button" className="btn btn-primary min-h-12" onClick={done}>Done{picked.length ? ` (${picked.length})` : ""}</button>
        </div>
      </dialog>
    </div>
  );
}
