"use client";
import { useActionState, useState } from "react";
import { buttonClass } from "@core/ui";
import { CAP_LONG, CAP_NAME } from "../config/caps";
import { ALERT_KINDS, ALERT_LABEL, STATE_LEN } from "./alert-kinds";
import { alertAction, checkinAction, spotAction, type LocalState } from "./local-actions";

// Client forms for W36: check in, set my Local spot (from the phone's location), and the admin alert form.
function Said({ s }: { s: LocalState }) {
  return s.error ? <p role="alert" className="error-box">{s.error}</p> : s.done ? <p role="status" className="font-semibold">{s.done}</p> : null;
}
function useHere() {
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const ask = () => navigator.geolocation?.getCurrentPosition(
    (p) => { setHere({ lat: p.coords.latitude, lng: p.coords.longitude }); setWhy(null); },
    () => setWhy("Location is off for this site. You can still type the place."));
  return { here, why, ask };
}

export function CheckinForm({ place }: { place?: { kind: "event" | "profile"; id: string; name: string } }) {
  const [s, run, pending] = useActionState<LocalState, FormData>(checkinAction, {});
  const { here, why, ask } = useHere();
  return (
    <form action={run} className="grid gap-3">
      <Said s={s} />
      {place && <><input type="hidden" name="place_kind" value={place.kind} /><input type="hidden" name="place_id" value={place.id} /></>}
      <label className="grid gap-1 font-semibold">Where<input name="place_name" required maxLength={CAP_NAME} defaultValue={place?.name} className="input min-h-12" /></label>
      <label className="grid gap-1 font-semibold">Note (optional)<textarea name="note" rows={2} maxLength={CAP_LONG} className="input" /></label>
      {here && <><input type="hidden" name="lat" value={here.lat} /><input type="hidden" name="lng" value={here.lng} /></>}
      <button type="button" onClick={ask} className={buttonClass("secondary", "md", "justify-self-start")}>{here ? "Location added" : "Add my location"}</button>
      {why && <p className="text-[14.5px] text-muted">{why}</p>}
      <label className="grid gap-1 font-semibold">Who sees it
        <select name="audience" defaultValue="everyone" className="input min-h-12">
          <option value="everyone">Everyone</option><option value="followers">Followers</option><option value="friends">Friends</option><option value="only_me">Only me</option>
        </select>
      </label>
      <button type="submit" disabled={pending} className={buttonClass("primary", "md", "justify-self-start")}>Check in</button>
    </form>
  );
}

export function SpotForm({ has }: { has: boolean }) {
  const [s, run, pending] = useActionState<LocalState, FormData>(spotAction, {});
  const { here, why, ask } = useHere();
  return (
    <form action={run} className="flex flex-wrap items-center gap-2">
      {here && <><input type="hidden" name="lat" value={here.lat} /><input type="hidden" name="lng" value={here.lng} /></>}
      {!here ? <button type="button" onClick={ask} className={buttonClass("secondary", "md")}>{has ? "Move my spot here" : "Use where I am"}</button>
        : <button type="submit" disabled={pending} className={buttonClass("primary", "md")}>Save this spot</button>}
      {has && <button type="submit" name="clear" value="1" className="min-h-12 px-2 font-semibold text-muted underline">Clear spot</button>}
      {why && <p className="basis-full text-[14.5px] text-muted">{why}</p>}
      <Said s={s} />
    </form>
  );
}

export function AlertForm() {
  const [s, run, pending] = useActionState<LocalState, FormData>(alertAction, {});
  const field = "grid gap-1 font-semibold";
  return (
    <form action={run} className="grid gap-2 rounded-[14px] border border-line p-3">
      <Said s={s} />
      <div className="grid gap-2 sm:grid-cols-2">
        <label className={field}>Kind<select name="kind" className="input min-h-12">{ALERT_KINDS.map((k) => <option key={k} value={k}>{ALERT_LABEL[k]}</option>)}</select></label>
        <label className={field}>Level<select name="level" className="input min-h-12"><option value="yellow">Yellow</option><option value="red">Red</option></select></label>
      </div>
      <label className={field}>Title<input name="title" required maxLength={CAP_NAME} className="input min-h-12" /></label>
      <label className={field}>Details<textarea name="body" rows={2} maxLength={CAP_LONG} className="input" /></label>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className={field}>Source<input name="source" required maxLength={CAP_NAME} className="input min-h-12" /></label>
        <label className={field}>Source link<input name="source_url" type="url" className="input min-h-12" placeholder="https://" /></label>
        <label className={field}>State (two letters)<input name="state" maxLength={STATE_LEN} className="input min-h-12" /></label>
        <label className={field}>Ends<input name="expires_at" type="datetime-local" required className="input min-h-12" /></label>
        <label className={field}>Or a point: latitude<input name="lat" inputMode="decimal" className="input min-h-12" /></label>
        <label className={field}>Longitude<input name="lng" inputMode="decimal" className="input min-h-12" /></label>
        <label className={field}>Radius in miles<input name="radius_miles" inputMode="numeric" className="input min-h-12" /></label>
      </div>
      <button type="submit" disabled={pending} className={buttonClass("primary", "md", "justify-self-start")}>Post alert</button>
    </form>
  );
}
