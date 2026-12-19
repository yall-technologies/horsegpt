"use client";
import { useActionState, useState } from "react";
import { setListing, type DirState } from "@/app/(app)/directory/actions";
import { US_STATES } from "@core/config/states";
import { Button } from "@core/ui";
import { SERVICE_KINDS } from "./kinds";
import type { ListablePage } from "@/lib/data/directory";

// List one of my pages in the directory: what it does, town and state, and an optional map point for "near me".
export function ListingForm({ page }: { page: ListablePage }) {
  const [s, run, pending] = useActionState<DirState, FormData>(setListing, {});
  const [point, setPoint] = useState<{ lat: string; lng: string } | null>(page.lat !== null && page.lng !== null ? { lat: String(page.lat), lng: String(page.lng) } : null);
  const [msg, setMsg] = useState<string | null>(null);
  const id = page.id.slice(0, 8);
  function locate() {
    if (!("geolocation" in navigator)) { setMsg("This browser can't share a location."); return; }
    setMsg("Finding the location…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setPoint({ lat: p.coords.latitude.toFixed(3), lng: p.coords.longitude.toFixed(3) }); setMsg("Location added. Tap Save to keep it."); },
      () => setMsg("Location is off for HorseGPT. You can still be found by town and state."),
      { timeout: 10_000 });
  }
  return (
    <form action={run} className="grid gap-4">
      <input type="hidden" name="profile" value={page.id} />
      {point && <><input type="hidden" name="lat" value={point.lat} /><input type="hidden" name="lng" value={point.lng} /></>}
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && <p role="status" className="rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-4 py-3 text-ok">{s.done}</p>}
      <div className="field">
        <label htmlFor={`k-${id}`}>What does {page.name} do?</label>
        <select id={`k-${id}`} name="service_kind" defaultValue={page.service_kind ?? ""} className="input">
          <option value="">Not listed in the directory</option>
          {SERVICE_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field"><label htmlFor={`c-${id}`}>Town</label>
          <input id={`c-${id}`} name="city" defaultValue={page.city ?? ""} className="input" maxLength={80} autoComplete="address-level2" /></div>
        <div className="field"><label htmlFor={`s-${id}`}>State</label>
          <select id={`s-${id}`} name="state" defaultValue={page.state ?? ""} className="input">
            <option value="">Pick a state</option>
            {US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </select></div>
      </div>
      <div className="grid gap-2">
        <p className="font-semibold">Map point for &ldquo;near me&rdquo; <span className="font-normal text-muted">(optional)</span></p>
        <p className="text-[14.5px] text-muted">Use this only at the business itself, never a home address. Members see how far away you are.</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" icon="pin" onClick={locate}>{point ? "Update to where I am now" : "Use where I am now"}</Button>
          {point && <Button type="button" size="sm" variant="ghost" onClick={() => { setPoint(null); setMsg("Map point removed. Tap Save to keep it."); }}>Remove map point</Button>}
        </div>
        {msg && <p role="status" className="text-[14.5px] text-muted">{msg}</p>}
      </div>
      <Button type="submit" variant="primary" disabled={pending} className="sm:justify-self-start">{pending ? "Saving…" : "Save"}</Button>
    </form>
  );
}
