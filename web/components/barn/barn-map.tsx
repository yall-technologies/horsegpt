"use client";
import { Fragment, useEffect, useId, useOptimistic, useRef, useState, useTransition } from "react";
import { placeRectAction } from "@/app/(app)/barn/places/actions";
import { moveHorseAction, type ActionResult } from "@/app/(app)/barn/actions";
import { cx } from "@core/ui/cx";
import { PLACE_LABEL } from "@/lib/barn-shared";
import { MAP_MAX, autoLayout, barSpan, boxAt, clampRect, groupsOn, type Group, type PlaceGeo, type Rect } from "@/lib/barn-map";
import { DAY_NAMES } from "@/lib/barn-shared";
import { HorseChip, MoveList, type MapHorse, type Point } from "./horse-chip";

const hm = (t: string | null) => { if (!t) return ""; const [h = 0, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const KIND_TONE: Record<string, string> = { stall: "bg-[#EFE8D8] border-[#C9BB98]", paddock: "bg-[#E4EFD9] border-[#A9C98F]", pasture: "bg-[#DCEBD0] border-[#8FBF73]", arena: "bg-[#F1E3CF] border-[#D3B07F]", round_pen: "bg-[#F1E3CF] border-[#D3B07F]", wash_rack: "bg-[#DDEAF1] border-[#9CC1D6]", other: "bg-soft border-line" };

/** A box this tall has room for its kind as well as its name and who is in it. */
const ROOMY = 1000;

/** Dragging a horse this close to an edge scrolls, since the finger is busy. */
const EDGE_PX = 48;
const SCROLL_PX = 16;
const NOWHERE = "nowhere";

type MapProps = { places: PlaceGeo[]; horses: MapHorse[]; at: Record<string, string>; today: string; onNote: (r: ActionResult) => void };

/** The barn map: places as boxes with horses in them. Drag a box (or use the arrow keys) to save its spot; drag a horse to move it. */
export function BarnMap({ places, horses, at, today, onNote }: MapProps) {
  const spots = autoLayout(places);
  const [drag, setDrag] = useState<{ id: string; rect: Rect } | null>(null);
  const [saved, setSaved] = useState<Record<string, Rect>>({});
  const box = useRef<HTMLDivElement>(null);
  const start = useRef<{ px: number; py: number; rect: Rect } | null>(null);
  const [, run] = useTransition();
  const hint = useId();
  const root = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const loose = useRef<HTMLDivElement>(null);
  const refocus = useRef<string | null>(null);
  const [ghost, setGhost] = useState<(Point & { name: string }) | null>(null);
  const [picked, setPicked] = useState<MapHorse | null>(null);
  // Shows the move right away; if the save fails the horse falls back to where the server says it is.
  const [shownAt, showMove] = useOptimistic(at, (cur: Record<string, string>, m: { horse: string; place: string | null }) => ({ ...cur, [m.horse]: m.place ?? NOWHERE }));
  const placeOf = (horse: string) => { const p = shownAt[horse]; return p && p !== NOWHERE ? p : null; };
  // A moved chip is a new element, so put the keyboard back on it.
  useEffect(() => {
    if (!refocus.current || picked) return;
    root.current?.querySelector<HTMLElement>(`[data-chip="${refocus.current}"]`)?.focus();
    refocus.current = null;
  });
  const moveHorse = (horse: string, place: string | null) => {
    if (place === placeOf(horse)) return;
    run(async () => {
      showMove({ horse, place });
      onNote(await moveHorseAction(horse, place, today).catch(() => ({ ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again." })));
    });
  };
  const rectOf = (id: string) => (drag?.id === id ? drag.rect : saved[id] ?? spots.get(id)!);
  const save = (id: string, r: Rect) => { setSaved((s) => ({ ...s, [id]: r })); run(async () => onNote(await placeRectAction(id, r.x, r.y, r.w, r.h))); };
  const down = (e: React.PointerEvent, id: string) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { px: e.clientX, py: e.clientY, rect: rectOf(id) };
    setDrag({ id, rect: rectOf(id) });
  };
  const move = (e: React.PointerEvent, id: string) => {
    if (!start.current || drag?.id !== id || !box.current) return;
    const b = box.current.getBoundingClientRect();
    const dx = ((e.clientX - start.current.px) / b.width) * MAP_MAX, dy = ((e.clientY - start.current.py) / b.height) * MAP_MAX;
    setDrag({ id, rect: clampRect({ ...start.current.rect, x: Math.round((start.current.rect.x + dx) / 50) * 50, y: Math.round((start.current.rect.y + dy) / 50) * 50 }) });
  };
  const up = (id: string) => { if (drag?.id === id && start.current && (drag.rect.x !== start.current.rect.x || drag.rect.y !== start.current.rect.y)) save(id, drag.rect); start.current = null; setDrag(null); };
  const key = (e: React.KeyboardEvent, id: string) => {
    const d: Record<string, [number, number]> = { ArrowLeft: [-100, 0], ArrowRight: [100, 0], ArrowUp: [0, -100], ArrowDown: [0, 100] };
    const step = d[e.key];
    if (!step) return;
    e.preventDefault();
    const r = rectOf(id);
    save(id, clampRect({ ...r, x: r.x + step[0], y: r.y + step[1] }));
  };
  const inside = (p: Point, el: HTMLElement | null) => {
    const r = el?.getBoundingClientRect();
    return !!r && p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
  };
  const drop = (horse: string, p: Point) => {
    if (inside(p, loose.current)) return moveHorse(horse, null);
    if (!box.current || !inside(p, view.current)) return;
    const b = box.current.getBoundingClientRect();
    const place = boxAt({ x: ((p.x - b.left) / b.width) * MAP_MAX, y: ((p.y - b.top) / b.height) * MAP_MAX }, places.map((x) => ({ id: x.id, rect: rectOf(x.id) })));
    if (place) moveHorse(horse, place);
  };
  const carry = (name: string, p: Point | null) => {
    setGhost(p && { ...p, name });
    const v = view.current;
    if (!p || !v) return;
    const r = v.getBoundingClientRect();
    if (p.y >= r.top && p.y <= r.bottom) v.scrollLeft += p.x > r.right - EDGE_PX ? SCROLL_PX : p.x < r.left + EDGE_PX ? -SCROLL_PX : 0;
    window.scrollBy(0, p.y > window.innerHeight - EDGE_PX ? SCROLL_PX : p.y < EDGE_PX ? -SCROLL_PX : 0);
  };
  const chip = (h: MapHorse) => <HorseChip key={h.id} horse={h} hint={hint} onDrag={(p) => carry(h.name, p)} onDrop={(p) => drop(h.id, p)} onPick={() => setPicked(h)} />;
  const nowhere = horses.filter((h) => !placeOf(h.id));
  return (
    <div ref={root} className="grid gap-2">
      <div ref={view} className="overflow-x-auto rounded-[16px] border-[1.5px] border-line">
      <div ref={box} data-testid="barn-map" role="group" aria-label="Barn map" className="relative aspect-[4/3] w-full min-w-[1040px] overflow-hidden bg-[#F6F3EA]"
        style={{ backgroundImage: "linear-gradient(#0000000d 1px, transparent 1px), linear-gradient(90deg, #0000000d 1px, transparent 1px)", backgroundSize: "10% 10%" }}>
        {places.map((p) => {
          const r = rectOf(p.id);
          const who = horses.filter((h) => placeOf(h.id) === p.id);
          const over = p.capacity != null && who.length > p.capacity;
          const spot = { left: `${r.x / 100}%`, top: `${r.y / 100}%`, width: `${r.w / 100}%`, height: `${r.h / 100}%` };
          // The horses sit on top of the box, not inside it, so dragging one never drags the box.
          return (
            <Fragment key={p.id}>
            <div role="button" tabIndex={0}
              onPointerDown={(e) => down(e, p.id)} onPointerMove={(e) => move(e, p.id)} onPointerUp={() => up(p.id)} onPointerCancel={() => up(p.id)} onKeyDown={(e) => key(e, p.id)}
              style={spot}
              className={cx("absolute grid cursor-grab touch-none content-start overflow-hidden rounded-[10px] border-2 p-1 text-[12.5px] leading-tight shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal active:cursor-grabbing", KIND_TONE[p.kind] ?? KIND_TONE.other, over && "border-[#92261A]")}>
              <span className="truncate font-semibold">{p.name}</span>
              {(r.h > ROOMY || !who.length) && <span className="truncate text-muted">{PLACE_LABEL[p.kind] ?? p.kind}{p.capacity ? ` · ${who.length}/${p.capacity}` : ""}</span>}
              <span className="sr-only">Drag, or use the arrow keys, to move it on the map.</span>
            </div>
            {who.length > 0 && (
              <div role="group" aria-label={p.name} style={spot} className={cx("pointer-events-none absolute flex flex-wrap content-start gap-1 overflow-y-auto px-1", r.h > ROOMY ? "pt-[38px]" : "pt-[22px]")}>
                {who.map(chip)}
              </div>
            )}
            </Fragment>
          );
        })}
      </div>
      </div>
      <div ref={loose} role="group" aria-label="Not in a place" className="flex min-h-16 flex-wrap items-center gap-2 rounded-[16px] border-[1.5px] border-line px-3 py-2">
        <span className="font-semibold">Not in a place</span>
        {nowhere.length ? nowhere.map(chip) : <span className="text-muted">Every horse has a place.</span>}
      </div>
      <p className="text-[14.5px] text-muted">Drag a box to where it sits in your barn. Where you drop it is saved for everyone.</p>
      <p className="text-[14.5px] text-muted">Drag a horse to another box to move it today. You can also tap its name and pick a place.</p>
      <span id={hint} className="sr-only">Drag to another box, or press Enter to pick a place.</span>
      {ghost && <span aria-hidden="true" data-no-translate style={{ left: ghost.x, top: ghost.y }} className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded-[10px] border-[1.5px] border-teal bg-white px-3 py-2 text-[14px] font-semibold text-ink shadow-md">{ghost.name}</span>}
      <MoveList horse={picked} from={picked ? placeOf(picked.id) : null} places={places} onClose={() => setPicked(null)}
        onMove={(place) => { if (picked) { refocus.current = picked.id; setPicked(null); moveHorse(picked.id, place); } }} />
    </div>
  );
}

/** Who is out when, one day at a time, with each group as a bar from out time to in time. */
export function TurnoutTimeline({ groups, placeName, today }: { groups: Group[]; placeName: Map<string, string>; today: number }) {
  const [dow, setDow] = useState(today);
  const list = groupsOn(groups, dow);
  const hours = [6, 9, 12, 15, 18, 21];
  return (
    <div className="grid gap-3">
      <div role="group" aria-label="Pick a day" className="flex flex-wrap gap-2">
        {DAY_NAMES.map((d, i) => (
          <button key={d} type="button" aria-pressed={dow === i} onClick={() => setDow(i)}
            className={cx("min-h-11 min-w-14 rounded-[12px] border-[1.5px] px-3 font-semibold", dow === i ? "border-ink bg-ink text-white" : "border-line bg-card hover:bg-soft")}>{d}</button>
        ))}
      </div>
      {list.length === 0 ? <p className="text-muted">No turnout groups go out on this day.</p> : (
        <div className="grid gap-2 rounded-[16px] border border-line bg-card p-3">
          <div className="relative ml-0 h-5 text-[13px] text-muted md:ml-[200px]" aria-hidden="true">
            {hours.map((h) => <span key={h} className="absolute -translate-x-1/2" style={{ left: `${((h - 5) / 16) * 100}%` }}>{h % 12 || 12}{h < 12 ? "a" : "p"}</span>)}
          </div>
          <ul className="grid gap-2">
            {list.map((g) => {
              const b = barSpan(g, 5, 21);
              return (
                <li key={g.id} className="grid items-center gap-1 md:grid-cols-[200px_1fr] md:gap-3">
                  <span className="min-w-0"><span className="block font-semibold long-text">{g.name}</span><span className="block text-[14px] text-muted">{g.placeId ? placeName.get(g.placeId) ?? "" : ""} {g.outAt ? `${hm(g.outAt)} to ${hm(g.inAt)}` : "Times not set"}</span></span>
                  <span className="relative block h-9 rounded-[8px] bg-soft" aria-hidden="true">
                    {b && <span className="absolute inset-y-1 rounded-[6px] bg-teal" style={{ left: `${b.left}%`, width: `${b.width}%` }} />}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
