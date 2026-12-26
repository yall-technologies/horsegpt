"use client";
import { useEffect, useState } from "react";
import { EventRuleFields } from "@features/events-entries";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { EVENT_KINDS } from "@/lib/producer-core";
import { useOnHydrated } from "@core/ui/use-on-hydrated";

export type EventDefaults = {
  name?: string; kind?: string; disciplines?: string; starts_on?: string; ends_on?: string; venue?: string; city?: string; state?: string;
  lat?: string; lng?: string; timezone?: string; entries_open_at?: string; entries_close_at?: string; payment_link?: string; contact?: string;
  about?: string; added_money?: string; terms?: boolean; flyer?: string | null; venue_map?: string | null; address?: string | null; enter_how?: string | null; entry_terms?: string | null;
  cover?: string | null; ground?: string | null;
};

// The event's details, shared by "Create an event" and the event's Details section.
export function EventFields({ d = {}, covers, grounds }: { d?: EventDefaults; covers?: string[]; grounds?: string[] }) {
  const [lat, setLat] = useState(d.lat ?? "");
  const [lng, setLng] = useState(d.lng ?? "");
  const [tz, setTz] = useState(d.timezone ?? "");
  const [geo, setGeo] = useState<string | null>(null);
  // No saved zone yet: start from the phone's own clock zone once the page runs in the browser.
  useOnHydrated(() => { if (!d.timezone) setTz(Intl.DateTimeFormat().resolvedOptions().timeZone ?? ""); });
  const locate = () => {
    if (!("geolocation" in navigator)) { setGeo("This browser can't share its location. Type the spot instead."); return; }
    setGeo("Finding you…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setLat(p.coords.latitude.toFixed(5)); setLng(p.coords.longitude.toFixed(5)); setGeo("Location added."); },
      () => setGeo("Location wasn't shared. Type the spot instead, or allow location for this site."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };
  return (
    <div className="grid gap-4">
      <input type="hidden" name="timezone" value={tz} />
      <div className="grid gap-3 md:grid-cols-[2fr_1fr]">
        <Field label="Event name" htmlFor="ev-name"><TextInput id="ev-name" name="name" required maxLength={160} defaultValue={d.name} autoComplete="off" /></Field>
        <Field label="Kind of event" htmlFor="ev-kind">
          <Select id="ev-kind" name="kind" defaultValue={d.kind ?? "jackpot"}>
            {EVENT_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Disciplines" htmlFor="ev-disc" hint="Separate with commas, for example: Barrel racing, Poles">
        <TextInput id="ev-disc" name="disciplines" defaultValue={d.disciplines} aria-describedby="ev-disc-hint" />
      </Field>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="First day" htmlFor="ev-start"><TextInput id="ev-start" name="starts_on" type="date" required defaultValue={d.starts_on} /></Field>
        <Field label="Last day (optional)" htmlFor="ev-end"><TextInput id="ev-end" name="ends_on" type="date" defaultValue={d.ends_on} /></Field>
      </div>
      <fieldset className="grid gap-3 rounded-[14px] border border-line p-3 md:p-4">
        <legend className="px-1 font-semibold">Where</legend>
        <Field label="Venue or arena" htmlFor="ev-venue"><TextInput id="ev-venue" name="venue" maxLength={160} defaultValue={d.venue} /></Field>
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <Field label="City" htmlFor="ev-city"><TextInput id="ev-city" name="city" maxLength={80} defaultValue={d.city} autoComplete="address-level2" /></Field>
          <Field label="State" htmlFor="ev-state"><TextInput id="ev-state" name="state" maxLength={2} defaultValue={d.state} autoComplete="address-level1" className="uppercase" /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Latitude" htmlFor="ev-lat"><TextInput id="ev-lat" name="lat" inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} /></Field>
          <Field label="Longitude" htmlFor="ev-lng"><TextInput id="ev-lng" name="lng" inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} /></Field>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" size="sm" icon="pin" onClick={locate}>Use my location</Button>
          <p role="status" aria-live="polite" className="text-[15px] text-muted">{geo ?? "Standing at the arena? Tap to fill the map spot."}</p>
        </div>
      </fieldset>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Entries open" htmlFor="ev-open"><TextInput id="ev-open" name="entries_open_at" type="datetime-local" defaultValue={d.entries_open_at} /></Field>
        <Field label="Entries close" htmlFor="ev-close"><TextInput id="ev-close" name="entries_close_at" type="datetime-local" defaultValue={d.entries_close_at} /></Field>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Payment link (optional)" htmlFor="ev-pay" hint="Your own Square, PayPal or Venmo page. HorseGPT doesn't take payments yet.">
          <TextInput id="ev-pay" name="payment_link" type="url" inputMode="url" placeholder="https://" defaultValue={d.payment_link} aria-describedby="ev-pay-hint" />
        </Field>
        <Field label="Added money for the event" htmlFor="ev-added"><TextInput id="ev-added" name="added_money" inputMode="decimal" placeholder="0" defaultValue={d.added_money} /></Field>
      </div>
      <Field label="Contact for riders" htmlFor="ev-contact" hint="Office phone or email riders may use. Shown to signed-in members.">
        <TextInput id="ev-contact" name="contact" maxLength={300} defaultValue={d.contact} aria-describedby="ev-contact-hint" />
      </Field>
      <EventRuleFields d={d} covers={covers} grounds={grounds} />
      <Field label="About this event" htmlFor="ev-about"><TextArea id="ev-about" name="about" maxLength={4000} defaultValue={d.about} /></Field>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Flyer picture" htmlFor="ev-flyer" hint={d.flyer ? "A flyer is on file. Pick a new one to replace it." : "JPG, PNG or WebP, up to 5 MB."}>
          <input id="ev-flyer" name="flyer" type="file" accept="image/jpeg,image/png,image/webp" className="input min-h-14 py-3 md:min-h-12" aria-describedby="ev-flyer-hint" />
        </Field>
        <Field label="Venue map picture" htmlFor="ev-map" hint={d.venue_map ? "A map is on file. Pick a new one to replace it." : "Stalls, parking, warm-up pen."}>
          <input id="ev-map" name="venue_map" type="file" accept="image/jpeg,image/png,image/webp" className="input min-h-14 py-3 md:min-h-12" aria-describedby="ev-map-hint" />
        </Field>
      </div>
      <label className="flex min-h-12 items-start gap-3">
        <input type="checkbox" name="terms" defaultChecked={d.terms ?? true} className="mt-1 h-5 w-5 shrink-0" />
        <span>My entry terms say results may be posted on HorseGPT.</span>
      </label>
    </div>
  );
}
