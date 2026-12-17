"use client";
import { useState } from "react";
import { addStopAction, type FormResult } from "@/app/(app)/travel/actions";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Badge, Button, Card, Icon } from "@/components/ui";
import type { StopStats, TravelStop } from "@/lib/data/travel";
import { STOP_TYPES, stopTypeLabel } from "@/lib/travel/stop-types";
import { addStayAction } from "@/app/(app)/travel/actions";
import { haversine, METERS_PER_MILE } from "@/lib/travel/gpx";
import { US_STATES, stateName } from "@/lib/travel/states";
import { Note, Submit, useKeepForm } from "./ui";

const mapsUrl = (s: Pick<TravelStop, "name" | "city" | "state" | "lat" | "lng" | "mapUrl">) =>
  s.mapUrl ? s.mapUrl : s.lat !== null && s.lng !== null
    ? `https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([s.name, s.city, s.state].filter(Boolean).join(", "))}`;

const yes = (v: boolean | null, label: string) => (v ? label : null);

function StopCard({ s, miles, actions, stats, today }: { s: TravelStop; miles: number | null; actions?: React.ReactNode; stats?: StopStats; today?: string }) {
  const has = [s.stalls ? `${s.stalls} stalls` : null, yes(s.hasPaddocks, "Paddocks"), yes(s.rigParking, "Rig parking"), yes(s.hookups, "Hookups"), yes(s.peopleLodging, "Rooms for people")].filter(Boolean);
  return (
    <Card className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[18px] long-text">{s.name}</h3>
        <Badge>{stopTypeLabel(s.stopType)}</Badge>
        {s.status === "pending" && <Badge tone="warn"><Icon name="clock" size={14} />Waiting for review</Badge>}
        {s.status === "hidden" && <Badge tone="danger">Hidden</Badge>}
      </div>
      <p className="text-muted">{[s.city, stateName(s.state)].filter(Boolean).join(", ")}{miles !== null ? ` · about ${Math.round(miles)} miles away` : ""}</p>
      {has.length > 0 && <ul className="flex flex-wrap gap-1.5" aria-label="Has">{has.map((h) => <li key={h}><Badge tone="teal">{h}</Badge></li>)}</ul>}
      {s.priceNote && <p><span className="font-semibold">Price:</span> {s.priceNote}</p>}
      {s.notes && <p className="long-text whitespace-pre-line">{s.notes}</p>}
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <a href={mapsUrl(s)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold"><Icon name="pin" size={18} />Open in maps<span className="sr-only"> (opens in a new tab)</span></a>
        {s.phone && <a href={`tel:${s.phone.replace(/[^0-9+]/g, "")}`} className="inline-flex min-h-11 items-center font-semibold">Call {s.phone}</a>}
        {s.website && <a href={s.website} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center font-semibold">Website<span className="sr-only"> (opens in a new tab)</span></a>}
      </div>
      {stats && stats.stays > 0 && <p className="text-[15px] text-muted">{stats.stays} {stats.stays === 1 ? "member has" : "members have"} stayed here{stats.lastOn ? `, most recently ${stats.lastOn}` : ""}.</p>}
      {today && (s.status === "listed" || s.mine) ? (
        <details className="group">
          <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1 font-semibold text-teal">{stats?.mine ? "We stayed here again" : "We stayed here"}<Icon name="chevronDown" size={18} className="group-open:rotate-180" /></summary>
          <form action={addStayAction} className="mt-2 flex flex-wrap items-end gap-2">
            <input type="hidden" name="stop" value={s.id} />
            <div className="field"><label htmlFor={`on-${s.id}`}>Date</label><input id={`on-${s.id}`} name="on" type="date" max={today} defaultValue={today} required className="input min-h-12" /></div>
            <div className="field min-w-[180px] flex-1"><label htmlFor={`nt-${s.id}`}>Note (optional)</label><input id={`nt-${s.id}`} name="note" maxLength={300} className="input min-h-12" placeholder="For example: easy pull-through" /></div>
            <Button type="submit" size="sm" variant="secondary" icon="check">Save</Button>
          </form>
        </details>
      ) : null}
      {actions}
    </Card>
  );
}

// The directory list, with "nearest first" once the member shares their location.
export function StopList({ stops, renderActions, stats, today }: { stops: TravelStop[]; renderActions?: Record<string, React.ReactNode>; stats?: Record<string, StopStats>; today?: string }) {
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const withPlace = stops.some((s) => s.lat !== null && s.lng !== null);
  const dist = (s: TravelStop) => (me && s.lat !== null && s.lng !== null ? haversine(me, { lat: s.lat, lng: s.lng }) / METERS_PER_MILE : null);
  const list = me ? [...stops].sort((a, b) => (dist(a) ?? Infinity) - (dist(b) ?? Infinity)) : stops;
  return (
    <div className="grid gap-3">
      {withPlace && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant={me ? "primary" : "secondary"} icon="pin" onClick={() => {
            setProblem(null);
            if (!navigator.geolocation) { setProblem("This browser can't share your location."); return; }
            navigator.geolocation.getCurrentPosition((p) => setMe({ lat: p.coords.latitude, lng: p.coords.longitude }),
              () => setProblem("Location is off. Allow location for this site in your phone's settings, then try again."), { enableHighAccuracy: false, timeout: 15000 });
          }}>{me ? "Sorted nearest first" : "Nearest to me first"}</Button>
          {problem && <p role="alert" className="text-error">{problem}</p>}
        </div>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {list.map((s) => <li key={s.id}><StopCard s={s} miles={dist(s)} actions={renderActions?.[s.id]} stats={stats?.[s.id]} today={today} /></li>)}
      </ul>
    </div>
  );
}

// Add a stop. It shows to the adder at once and to everyone once reviewed.
export function StopForm({ defaultState }: { defaultState?: string }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(addStopAction, null);
  const [where, setWhere] = useState<{ lat: string; lng: string } | null>(null);
  const [locNote, setLocNote] = useState<string | null>(null);
  const tri = (name: string, label: string) => (
    <Field label={label} htmlFor={name}>
      <Select id={name} name={name} defaultValue=""><option value="">Not sure</option><option value="yes">Yes</option><option value="no">No</option></Select>
    </Field>
  );
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-4">
      <Field label="What kind of place?" htmlFor="type">
        <Select id="type" name="type" defaultValue="overnight">{STOP_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
      </Field>
      <Field label="Name of the place" htmlFor="name"><TextInput id="name" name="name" required minLength={2} maxLength={120} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Town" htmlFor="city"><TextInput id="city" name="city" maxLength={80} /></Field>
        <Field label="State" htmlFor="state">
          <Select id="state" name="state" required defaultValue={defaultState ?? ""}><option value="">Pick a state</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select>
        </Field>
        <Field label="Map link (optional)" htmlFor="map" hint="A Google Maps or Apple Maps link. Starts with https://">
          <TextInput id="map" name="map" type="url" maxLength={400} pattern="https://.+" placeholder="https://" aria-describedby="map-hint" />
        </Field>
        <Field label="Phone (optional)" htmlFor="phone"><TextInput id="phone" name="phone" type="tel" maxLength={25} pattern="[0-9+() .\-]{7,25}" /></Field>
        <Field label="Website (optional)" htmlFor="website" hint="Starts with https://">
          <TextInput id="website" name="website" type="url" maxLength={300} pattern="https://.+" placeholder="https://" aria-describedby="website-hint" />
        </Field>
        <Field label="Stalls (optional)" htmlFor="stalls"><TextInput id="stalls" name="stalls" type="number" inputMode="numeric" min={0} max={2000} /></Field>
        <Field label="Price (optional)" htmlFor="price" hint="As they told you, for example $35 a stall a night">
          <TextInput id="price" name="price" maxLength={120} aria-describedby="price-hint" />
        </Field>
        {tri("paddocks", "Paddocks or turnout")}
        {tri("rig", "Room to park a rig")}
        {tri("hookups", "Hookups for living quarters")}
        {tri("lodging", "Rooms for people")}
      </div>
      <div className="grid gap-2 rounded-[12px] border border-line bg-side p-3">
        <p className="font-semibold">Where is it on the map? (optional)</p>
        <p className="text-[15px] text-muted">If you&rsquo;re there now, tap the button so others can sort stops by distance.</p>
        <input type="hidden" name="lat" value={where?.lat ?? ""} />
        <input type="hidden" name="lng" value={where?.lng ?? ""} />
        <Button size="sm" variant="secondary" icon="pin" className="justify-self-start" onClick={() => {
          if (!navigator.geolocation) { setLocNote("This browser can't share your location."); return; }
          navigator.geolocation.getCurrentPosition((p) => { setWhere({ lat: p.coords.latitude.toFixed(5), lng: p.coords.longitude.toFixed(5) }); setLocNote("Location added."); },
            () => setLocNote("Location is off. You can still save the stop without it."), { timeout: 15000 });
        }}>Use where I am now</Button>
        <p role="status" className={locNote ? "text-[15px]" : "sr-only"}>{locNote ?? ""}</p>
      </div>
      <Field label="Notes (optional)" htmlFor="stop-notes" hint="How to book, gate code rules, what it was like."><TextArea id="stop-notes" name="notes" maxLength={1000} aria-describedby="stop-notes-hint" /></Field>
      <Note result={s} />
      <Submit pending={pending} busy="Saving…" icon="check" className="justify-self-start">Add this stop</Submit>
    </form>
  );
}
