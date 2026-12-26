"use client";
import { type ReactNode, useState, useTransition } from "react";
import { deletePlaceAction, deleteTurnoutAction, moveHorseAction, saveTurnoutAction, type ActionResult } from "@/app/(app)/barn/actions";
import { horseFlagsAction, placeAction } from "@/app/(app)/barn/places/actions";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Badge, Button, EmptyState, Icon } from "@core/ui";
import { DAY_NAMES, PLACE_KINDS, PLACE_LABEL, type Assignment, type Place, type Turnout } from "@/lib/barn-shared";
import { FLAGS, FLAG_WORDS, pastureRest, restTarget as restOf, stripRest, turnoutConflicts, type PlaceGeo } from "@/lib/barn-map";
import { BarnMap, TurnoutTimeline } from "./barn-map";
import { Dialog, FormDialog, Note } from "./kit";

type Horse = { id: string; name: string; sex?: string | null };
const fmtDay = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const hm = (t: string | null) => { if (!t) return ""; const [h = 0, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
const daysWords = (d: number[]) => d.length === 7 ? "Every day" : d.length === 5 && [1, 2, 3, 4, 5].every((x) => d.includes(x)) ? "Weekdays" : [...d].sort().map((x) => DAY_NAMES[x]).join(", ");

/** Stalls and pastures, who is where, moves with history, and turnout groups. */
export function PlacesBoard({ places, assignments, turnout, horses, elsewhere = [], today, flags, dow, slots = {}, add }: { /** Horses at the person's other barns, which can be moved here. */ elsewhere?: Horse[]; slots?: Record<string, ReactNode>; add?: ReactNode; places: PlaceGeo[]; assignments: Assignment[]; turnout: Turnout[]; horses: Horse[]; today: string; flags: Record<string, string[]>; dow: number }) {
  const [note, setNote] = useState<ActionResult | null>(null);
  const [editPlace, setEditPlace] = useState<PlaceGeo | "new" | null>(null);
  const [editTurnout, setEditTurnout] = useState<Turnout | "new" | null>(null);
  const [moving, setMoving] = useState<Horse | null>(null);
  const [history, setHistory] = useState<Horse | null>(null);
  const [flagging, setFlagging] = useState<Horse | null>(null);
  const names = new Map(horses.map((h) => [h.id, h.name]));
  const placeName = new Map(places.map((p) => [p.id, p.name]));
  const current = new Map<string, Assignment>();
  for (const a of assignments) if (!a.endsOn || a.endsOn >= today) { const c = current.get(a.animalId); if (!c || a.startsOn >= c.startsOn) current.set(a.animalId, a); }
  const inPlace = (id: string) => horses.filter((h) => current.get(h.id)?.placeId === id);
  const nowhere = horses.filter((h) => !current.get(h.id));
  const flagMap = new Map(Object.entries(flags));
  const conflicts = turnoutConflicts(turnout, places, horses.map((h) => ({ id: h.id, name: h.name, sex: h.sex ?? null })), flagMap);
  const hereNames = Object.fromEntries(places.map((p) => [p.id, inPlace(p.id).map((h) => h.name)]));
  const rest = (p: PlaceGeo) => (p.kind === "pasture" || p.kind === "paddock" ? pastureRest(p, assignments, turnout, today) : null);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" icon="plus" onClick={() => setEditPlace("new")} className="max-md:w-full">Add a stall or pasture</Button>
        <Button icon="plus" onClick={() => setEditTurnout("new")} className="max-md:w-full">Add a turnout group</Button>
        {add}
      </div>
      <Note r={note} />

      {places.length > 0 && (
        <section aria-labelledby="h-map">
          <h2 id="h-map" className="mb-2.5">Barn map</h2>
          <BarnMap places={places} here={hereNames} onNote={setNote} />
        </section>
      )}

      {places.length === 0 ? (
        <EmptyState icon="farm" title="No stalls or pastures yet" body="Add your stalls, paddocks and pastures. Then put each horse where it lives and keep a history of every move.">
          <Button variant="primary" onClick={() => setEditPlace("new")}>Add a stall or pasture</Button>
        </EmptyState>
      ) : (
        <section aria-labelledby="h-places">
          <h2 id="h-places" className="mb-2.5">Places and who is in them</h2>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {places.map((p) => {
              const here = inPlace(p.id);
              return (
                <li key={p.id} className="grid content-start gap-2 rounded-[16px] border border-line bg-card p-4" aria-label={p.name}>
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[17px] long-text">{p.name}</h3>
                      <p className="text-[14.5px] text-muted">{PLACE_LABEL[p.kind] ?? p.kind}{p.capacity ? ` · room for ${p.capacity}` : ""}</p>
                    </div>
                    {p.capacity != null && here.length > p.capacity && <Badge tone="warn">Over room</Badge>}
                    <Button size="sm" variant="ghost" icon="pencil" onClick={() => setEditPlace(p)} aria-label={`Edit ${p.name}`}>Edit</Button>
                  </div>
                  {stripRest(p.notes) && <p className="text-[15px] long-text">{stripRest(p.notes)}</p>}
                  {(() => { const r = rest(p); if (!r) return null; return (
                    <p className="text-[15px]" data-testid="rest">{r.state === "in_use" ? "In use now." : r.state === "never" ? "Not used yet." : `Resting ${r.restDays} ${r.restDays === 1 ? "day" : "days"}.`}{r.target ? ` Your rest target is ${r.target} days.` : ""}{r.ready && <Badge tone="ok" className="ml-2">Rested</Badge>}</p>
                  ); })()}
                  {here.length === 0 ? <p className="text-[15px] text-muted">Empty</p> : (
                    <ul className="flex flex-wrap gap-2">{here.map((h) => <li key={h.id}><Badge tone="teal">{h.name}</Badge></li>)}</ul>
                  )}
                  {slots[p.id]}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {horses.length > 0 && (
        <section aria-labelledby="h-moves">
          <h2 id="h-moves" className="mb-2.5">Where each horse is</h2>
          {places.length === 0 && <p className="mb-2 text-muted">Add a place first, then you can move horses into it.</p>}
          <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
            {horses.map((h) => {
              const c = current.get(h.id);
              return (
                <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="font-semibold long-text">{h.name}{(flags[h.id] ?? []).map((f) => <Badge key={f} tone="warn" className="ml-2">{FLAG_WORDS[f]}</Badge>)}</p>
                    <p className="text-[15px] text-muted">{c ? `${placeName.get(c.placeId) ?? "A place"} since ${fmtDay(c.startsOn)}` : "Not placed yet"}</p>
                  </div>
                  <Button size="sm" disabled={places.length === 0} onClick={() => setMoving(h)} aria-label={`Move ${h.name}`}>Move</Button>
                  <Button size="sm" variant="ghost" onClick={() => setHistory(h)} aria-label={`History for ${h.name}`}>History</Button>
                  <Button size="sm" variant="ghost" onClick={() => setFlagging(h)} aria-label={`Turnout notes for ${h.name}`}>Turnout notes</Button>
                </li>
              );
            })}
          </ul>
          {nowhere.length > 0 && places.length > 0 && <p className="mt-2 text-[15px] text-muted">{nowhere.length} {nowhere.length === 1 ? "horse isn't" : "horses aren't"} in a place yet.</p>}
        </section>
      )}

      {elsewhere.length > 0 && places.length > 0 && (
        <details className="rounded-[16px] border border-line bg-card px-4 py-2">
          <summary className="min-h-12 cursor-pointer content-center font-semibold">Bring a horse from your other barns</summary>
          <ul className="divide-y divide-line">
            {elsewhere.map((h) => (
              <li key={h.id} className="flex items-center gap-3 py-2"><span className="long-text min-w-0 flex-1">{h.name}</span>
                <Button size="sm" onClick={() => setMoving(h)} aria-label={`Move ${h.name} here`}>Move here</Button></li>
            ))}
          </ul>
        </details>
      )}

      <section aria-labelledby="h-turnout">
        <h2 id="h-turnout" className="mb-2.5">Turnout groups</h2>
        {turnout.length > 0 && <div className="mb-3"><TurnoutTimeline groups={turnout} placeName={placeName} today={dow} /></div>}
        {conflicts.length > 0 && (
          <div role="status" aria-label="Turnout warnings" className="mb-3 grid gap-1 rounded-[16px] border-[1.5px] border-[#E3C98A] bg-gold-soft p-4">
            <h3 className="flex items-center gap-2 text-[17px]"><Icon name="alert" size={20} />{conflicts.length} {conflicts.length === 1 ? "thing" : "things"} to check before turnout</h3>
            <ul className="list-disc pl-6 text-[15.5px]">{conflicts.map((c, i) => <li key={i} className="long-text">{c.text}</li>)}</ul>
          </div>
        )}
        {turnout.length === 0 ? (
          <p className="rounded-[16px] border border-line bg-card p-4 text-muted">No turnout groups yet. A group is the horses that go out together, with the days and times.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {turnout.map((t) => (
              <li key={t.id} className="grid gap-1.5 rounded-[16px] border border-line bg-card p-4" aria-label={t.name}>
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[17px] long-text">{t.name}</h3>
                    <p className="text-[15px] text-muted">{daysWords(t.days)}{t.outAt ? ` · out ${hm(t.outAt)}` : ""}{t.inAt ? `, in ${hm(t.inAt)}` : ""}</p>
                  </div>
                  <Button size="sm" variant="ghost" icon="pencil" onClick={() => setEditTurnout(t)} aria-label={`Edit ${t.name}`}>Edit</Button>
                </div>
                {t.placeId && <p className="text-[15px]">Goes to {placeName.get(t.placeId) ?? "a place that was removed"}</p>}
                <ul className="flex flex-wrap gap-2">{t.animalIds.map((id) => <li key={id}><Badge>{names.get(id) ?? "A horse"}</Badge></li>)}</ul>
                {t.notes && <p className="text-[15px] long-text">{t.notes}</p>}
                {conflicts.filter((c) => c.groupId === t.id).map((c, i) => <p key={i} className="flex items-start gap-1.5 text-[15px] text-gold-ink"><Icon name="alert" size={16} className="mt-1 shrink-0" /><span className="long-text">{c.text}</span></p>)}
              </li>
            ))}
          </ul>
        )}
      </section>

      <FormDialog open={editPlace !== null} onClose={() => setEditPlace(null)} title={editPlace === "new" || editPlace === null ? "Add a stall or pasture" : "Change place"}
        action={placeAction} submitLabel={editPlace === "new" || editPlace === null ? "Add place" : "Save changes"} onDone={(r) => { setNote(r); setEditPlace(null); }}
        deleteLabel="Delete place" onDelete={editPlace && editPlace !== "new" ? () => deletePlaceAction(editPlace.id) : undefined}>
        {editPlace !== null && <PlaceFields p={editPlace === "new" ? null : editPlace} />}
      </FormDialog>
      <FormDialog open={editTurnout !== null} onClose={() => setEditTurnout(null)} title={editTurnout === "new" || editTurnout === null ? "Add a turnout group" : "Change turnout group"}
        action={saveTurnoutAction} submitLabel={editTurnout === "new" || editTurnout === null ? "Add group" : "Save changes"} onDone={(r) => { setNote(r); setEditTurnout(null); }}
        deleteLabel="Delete group" onDelete={editTurnout && editTurnout !== "new" ? () => deleteTurnoutAction(editTurnout.id) : undefined}>
        {editTurnout !== null && <TurnoutFields t={editTurnout === "new" ? null : editTurnout} places={places} horses={horses} />}
      </FormDialog>
      <FlagsDialog horse={flagging} current={flagging ? flags[flagging.id] ?? [] : []} today={today} onClose={() => setFlagging(null)} onDone={(r) => { setNote(r); setFlagging(null); }} />
      <MoveDialog horse={moving} places={places} today={today} current={moving ? current.get(moving.id) ?? null : null} onClose={() => setMoving(null)} onDone={(r) => { setNote(r); setMoving(null); }} />
      <HistoryDialog horse={history} assignments={assignments} placeName={placeName} onClose={() => setHistory(null)} />
    </div>
  );
}

function PlaceFields({ p }: { p: PlaceGeo | null }) {
  return (
    <>
      {p && <input type="hidden" name="id" value={p.id} />}
      <Field label="Name" htmlFor="pl-name"><TextInput id="pl-name" name="name" required maxLength={60} defaultValue={p?.name ?? ""} placeholder="For example: Stall 4" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Kind" htmlFor="pl-kind"><Select id="pl-kind" name="kind" defaultValue={p?.kind ?? "stall"}>{PLACE_KINDS.map((k) => <option key={k} value={k}>{PLACE_LABEL[k]}</option>)}</Select></Field>
        <Field label="Room for" htmlFor="pl-cap" hint="Horses (optional)"><TextInput id="pl-cap" name="capacity" type="number" inputMode="numeric" min={1} max={500} defaultValue={p?.capacity ?? ""} /></Field>
      </div>
      <Field label="Rest days between uses (optional)" htmlFor="pl-rest" hint="For pastures and paddocks: how many days you want it to rest. Your own number."><TextInput id="pl-rest" name="rest" type="number" inputMode="numeric" min={1} max={365} defaultValue={restOf(p?.notes ?? null) ?? ""} /></Field>
      <Field label="Notes (optional)" htmlFor="pl-notes"><TextArea id="pl-notes" name="notes" maxLength={900} defaultValue={stripRest(p?.notes ?? null)} rows={3} /></Field>
    </>
  );
}

function TurnoutFields({ t, places, horses }: { t: Turnout | null; places: Place[]; horses: Horse[] }) {
  return (
    <>
      {t && <input type="hidden" name="id" value={t.id} />}
      <Field label="Group name" htmlFor="to-name"><TextInput id="to-name" name="name" required maxLength={60} defaultValue={t?.name ?? ""} placeholder="For example: Mares, morning" /></Field>
      <Field label="Goes to" htmlFor="to-place">
        <Select id="to-place" name="place" defaultValue={t?.placeId ?? ""}><option value="">Not set</option>{places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
      </Field>
      <fieldset className="grid gap-1">
        <legend className="mb-1 font-semibold">Days</legend>
        <div className="flex flex-wrap gap-2">
          {DAY_NAMES.map((d, i) => (
            <label key={d} className="inline-flex min-h-12 min-w-14 cursor-pointer items-center justify-center gap-2 rounded-[12px] border-[1.5px] border-line px-3 has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
              <input type="checkbox" name="days" value={i} defaultChecked={t ? t.days.includes(i) : true} className="h-5 w-5" />{d}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Out at" htmlFor="to-out"><TextInput id="to-out" name="out" type="time" defaultValue={t?.outAt ?? "08:00"} /></Field>
        <Field label="In at" htmlFor="to-in"><TextInput id="to-in" name="in" type="time" defaultValue={t?.inAt ?? "16:00"} /></Field>
      </div>
      {horses.length > 0 && (
        <fieldset className="grid gap-1">
          <legend className="mb-1 font-semibold">Horses in this group</legend>
          <div className="grid gap-1 sm:grid-cols-2">
            {horses.map((h) => (
              <label key={h.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3">
                <input type="checkbox" name="horses" value={h.id} defaultChecked={t?.animalIds.includes(h.id)} className="h-5 w-5" /><span className="long-text">{h.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <Field label="Notes (optional)" htmlFor="to-notes"><TextArea id="to-notes" name="notes" maxLength={1000} defaultValue={t?.notes ?? ""} rows={3} /></Field>
    </>
  );
}

function MoveDialog({ horse, places, today, current, onClose, onDone }: { horse: Horse | null; places: Place[]; today: string; current: Assignment | null; onClose: () => void; onDone: (r: ActionResult) => void }) {
  const [place, setPlace] = useState("");
  const [on, setOn] = useState(today);
  const [r, setR] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const [lastHorse, setLastHorse] = useState<string | null>(null);
  if ((horse?.id ?? null) !== lastHorse) { setLastHorse(horse?.id ?? null); setPlace(""); setOn(today); setR(null); }
  return (
    <FormShell open={horse !== null} onClose={onClose} title={horse ? `Move ${horse.name}` : "Move"}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (!horse) return; start(async () => { const res = await moveHorseAction(horse.id, place || null, on); if (res.ok) onDone(res); else setR(res); }); }}>
        <p className="text-muted">{current ? "Now: the place below. Moving keeps the old stay in the history." : "Not in a place yet."}</p>
        <Field label="Move to" htmlFor="mv-place">
          <Select id="mv-place" value={place} onChange={(e) => setPlace(e.target.value)} required>
            <option value="" disabled>Pick a place</option>
            {places.filter((p) => p.id !== current?.placeId).map((p) => <option key={p.id} value={p.id}>{p.name} ({PLACE_LABEL[p.kind] ?? p.kind})</option>)}
          </Select>
        </Field>
        <Field label="From" htmlFor="mv-on"><TextInput id="mv-on" type="date" max={today} value={on} onChange={(e) => setOn(e.target.value)} required /></Field>
        {r && !r.ok && <Note r={r} />}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={pending || !place} className="max-md:w-full">{pending ? "Moving..." : "Move horse"}</Button>
          {current && <Button variant="ghost" disabled={pending} className="max-md:w-full"
            onClick={() => horse && start(async () => { const res = await moveHorseAction(horse.id, null, on); if (res.ok) onDone(res); else setR(res); })}>Take out of its place</Button>}
        </div>
      </form>
    </FormShell>
  );
}

function FormShell({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  return <Dialog open={open} onClose={onClose} title={title}>{children}</Dialog>;
}

function HistoryDialog({ horse, assignments, placeName, onClose }: { horse: Horse | null; assignments: Assignment[]; placeName: Map<string, string>; onClose: () => void }) {
  const rows = horse ? assignments.filter((a) => a.animalId === horse.id).sort((a, b) => b.startsOn.localeCompare(a.startsOn)) : [];
  return (
    <FormShell open={horse !== null} onClose={onClose} title={horse ? `Where ${horse.name} has been` : "History"}>
      {rows.length === 0 ? <p className="text-muted">No moves saved yet.</p> : (
        <ol aria-label="Moves, newest first" className="divide-y divide-line rounded-[12px] border border-line">
          {rows.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-3 px-3 py-2">
              <Icon name="pin" size={18} className="text-teal" />
              <span className="min-w-0 flex-1 font-semibold long-text">{placeName.get(a.placeId) ?? "A place that was removed"}</span>
              <span className="text-[15px] text-muted">{fmtDay(a.startsOn)} to {a.endsOn ? fmtDay(a.endsOn) : "now"}</span>
            </li>
          ))}
        </ol>
      )}
    </FormShell>
  );
}

function FlagsDialog({ horse, current, today, onClose, onDone }: { horse: Horse | null; current: string[]; today: string; onClose: () => void; onDone: (r: ActionResult) => void }) {
  const [picked, setPicked] = useState<string[]>(current);
  const [r, setR] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const [last, setLast] = useState<string | null>(null);
  if ((horse?.id ?? null) !== last) { setLast(horse?.id ?? null); setPicked(current); setR(null); }
  return (
    <FormShell open={horse !== null} onClose={onClose} title={horse ? `Turnout notes for ${horse.name}` : "Turnout notes"}>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (!horse) return; start(async () => { const res = await horseFlagsAction(horse.id, picked, today); if (res.ok) onDone(res); else setR(res); }); }}>
        <p className="text-muted">Turnout groups warn you when a horse with one of these notes goes out with others.</p>
        {FLAGS.map((f) => (
          <label key={f} className="flex min-h-12 items-center gap-3 rounded-[12px] border border-line px-3">
            <input type="checkbox" className="h-5 w-5" checked={picked.includes(f)} onChange={(e) => setPicked(e.target.checked ? [...picked, f] : picked.filter((x) => x !== f))} />{FLAG_WORDS[f]}
          </label>
        ))}
        {r && !r.ok && <Note r={r} />}
        <Button type="submit" variant="primary" disabled={pending} className="justify-self-start max-md:w-full">{pending ? "Saving..." : "Save notes"}</Button>
      </form>
    </FormShell>
  );
}
