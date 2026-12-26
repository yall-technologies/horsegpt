"use client";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { Button, ConfirmButton, buttonClass } from "@core/ui";
import { groupHorses } from "../actions/group-horses";
import { moveHorses } from "../actions/move-horses";
import { removeList } from "../actions/remove-list";
import { TEXT } from "../config/limits";
import type { HorseList } from "../domain/horse-list";
import type { StoryState } from "../domain/milestone";
import { Said } from "./said";

export type BoardHorse = { id: string; name: string; details: string; place: string };

/** Tick horses to put them in a group, and type a new place beside any horse. Places are saved together. */
export function HorseBoard({ horses, groups }: { horses: BoardHorse[]; groups: HorseList[] }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [picked, setPicked] = useState<string[]>([]);
  const [places, setPlaces] = useState<Record<string, string>>({});
  const [show, setShow] = useState("");
  const [group, setGroup] = useState(groups[0]?.id ?? "");
  const [name, setName] = useState("");
  const [said, setSaid] = useState<StoryState>(null);
  const [gone, remove, removing] = useActionState<StoryState, FormData>(removeList, null);

  const shown = show ? horses.filter((h) => groups.find((g) => g.id === show)?.animals.includes(h.id)) : horses;
  const chosen = picked.filter((id) => shown.some((h) => h.id === id));
  const all = shown.length > 0 && chosen.length === shown.length;
  const moves = horses.flatMap((h) => { const place = places[h.id]; return place !== undefined && place.trim() !== h.place ? [{ id: h.id, place }] : []; });
  const run = (work: () => Promise<NonNullable<StoryState>>, after: () => void) => start(async () => { const r = await work(); setSaid(r); if (r.ok) after(); router.refresh(); });
  const pick = (id: string, on: boolean) => setPicked((p) => (on ? [...p, id] : p.filter((x) => x !== id)));
  const isNew = group === "";

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="field"><label htmlFor="show-group">Show</label>
          <select id="show-group" value={show} onChange={(e) => setShow(e.target.value)} className="input min-h-12"><option value="">All my horses</option>{groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.animals.length})</option>)}</select></div>
        {show && <form action={remove} onSubmit={() => setShow("")}><input type="hidden" name="list" value={show} /><ConfirmButton className={buttonClass("secondary")} label="Remove this group" confirmLabel="Tap again to remove this group" disabled={removing} /></form>}
      </div>
      <Said s={gone} />
      <label className="flex min-h-12 items-center gap-3 font-semibold"><input type="checkbox" checked={all} onChange={(e) => setPicked(e.target.checked ? shown.map((h) => h.id) : [])} className="h-5 w-5 accent-teal" />Pick all {shown.length}</label>
      <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="horse-board">
        {shown.map((h) => (
          <li key={h.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_260px] sm:items-center">
            <label className="flex min-h-12 min-w-0 items-center gap-3"><input type="checkbox" checked={picked.includes(h.id)} onChange={(e) => pick(h.id, e.target.checked)} className="h-5 w-5 shrink-0 accent-teal" />
              <span className="min-w-0"><span className="block font-semibold long-text">{h.name}</span><span className="block text-[15px] text-muted long-text">{h.details}</span></span></label>
            <input aria-label={`Where ${h.name} lives`} placeholder="Where it lives" maxLength={TEXT.place} value={places[h.id] ?? h.place} onChange={(e) => setPlaces((p) => ({ ...p, [h.id]: e.target.value }))} className="input min-h-12" />
          </li>
        ))}
      </ul>
      <div className="grid gap-4 rounded-[16px] border border-line bg-side p-4">
        <Said s={said} />
        <div className="grid gap-3 sm:flex sm:flex-wrap sm:items-end">
          <div className="field"><label htmlFor="to-group">Group</label>
            <select id="to-group" value={group} onChange={(e) => setGroup(e.target.value)} className="input min-h-12">{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}<option value="">New group</option></select></div>
          {isNew && <div className="field"><label htmlFor="new-group">Name for the new group</label><input id="new-group" value={name} maxLength={TEXT.groupName} onChange={(e) => setName(e.target.value)} className="input min-h-12" /></div>}
          <Button type="button" variant="primary" disabled={busy || !chosen.length} onClick={() => run(() => groupHorses(chosen, { id: group, name }, "in"), () => { setPicked([]); setName(""); })}>Put {chosen.length || ""} in the group</Button>
          {!isNew && <Button type="button" disabled={busy || !chosen.length} onClick={() => run(() => groupHorses(chosen, { id: group }, "out"), () => setPicked([]))}>Take out</Button>}
        </div>
        <Button type="button" variant="primary" disabled={busy || !moves.length} className="sm:justify-self-start" onClick={() => run(() => moveHorses(moves), () => setPlaces({}))}>Save {moves.length || ""} new {moves.length === 1 ? "place" : "places"}</Button>
      </div>
    </div>
  );
}
