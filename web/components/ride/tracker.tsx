"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { safetyAlertAction, safetyPingAction, saveTrackedRideAction, type FormResult } from "@/app/(app)/ride/actions";
import { FormNote, Select, TextArea } from "@/components/care/fields";
import { SentNote } from "./note";
import { Button } from "@core/ui/button";
import {
  clock, distWords, fallStep, haversine, mapsLink, newFallState, rideStats, speedWords, type Pt, type Units,
} from "@/lib/ride-core";
import { HowPicker } from "./log-form";
import { RideExtras } from "./billing-fields";
import { RouteSvg } from "./route-svg";

import { need } from "@core/data/need";
// GPS ride tracker. Points are kept on the phone (localStorage) while riding, so a reload, a dead
// screen or lost signal doesn't lose the ride. Saved to the server only when the rider taps Save.

type Status = "idle" | "tracking" | "paused" | "finished";
type Saved = {
  v: 1; clientRef: string; status: Status; startedAt: number; activeMs: number; resumedAt: number | null;
  pts: Pt[]; breaks: number[]; accSum: number; accN: number;
};
const KEY = "hg-ride-track-v1";
const MAX_ACCURACY_M = 50; // ignore fixes worse than this (indoors, first fix)
const PING_MS = 60_000;

const load = (): Saved | null => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
    return s && s.v === 1 && Array.isArray(s.pts) ? s : null;
  } catch { return null; }
};
const store = (s: Saved | null) => {
  try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* storage full: keep going in memory */ }
};
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ ((crypto.getRandomValues(new Uint8Array(1))[0] ?? 0) & (15 >> (Number(c) / 4)))).toString(16)));

type WakeLockLike = { release: () => Promise<void> };

export function Tracker({ horses, units, checkin }: { horses: { id: string; name: string }[]; units: Units; checkin: { backAt: string } | null }) {
  const router = useRouter();
  const id = useId();
  const [ride, setRide] = useState<Saved | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [gpsMsg, setGpsMsg] = useState<string | null>(null);
  const [resumed, setResumed] = useState(false);
  const [speed, setSpeed] = useState(0);
  const [result, setResult] = useState<FormResult>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [fallLeft, setFallLeft] = useState<number | null>(null);
  const [alertMsg, setAlertMsg] = useState<FormResult>(null);
  const rideRef = useRef<Saved | null>(null);
  const lastPos = useRef<{ lat: number; lng: number } | null>(null);
  const wake = useRef<WakeLockLike | null>(null);
  const lastStore = useRef(0);

  const update = useCallback((next: Saved | null, persist = true) => {
    rideRef.current = next;
    setRide(next ? { ...next } : null);
    if (persist) { store(next); lastStore.current = Date.now(); }
  }, []);

  // Pick up a ride left open (reload, phone locked, app closed).
  useEffect(() => {
    const t = setTimeout(() => {
      const s = load();
      if (s && s.status !== "idle") { update(s, false); setResumed(true); }
    }, 0);
    return () => clearTimeout(t);
  }, [update]);

  const status: Status = ride?.status ?? "idle";
  const active = status === "tracking" || status === "paused";

  // Keep the screen awake while tracking.
  const wakeOn = useCallback(async () => {
    try {
      const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<WakeLockLike> } }).wakeLock;
      if (wl && !wake.current) wake.current = await wl.request("screen");
    } catch { /* not allowed (low battery, not visible): fine */ }
  }, []);
  const wakeOff = useCallback(() => { wake.current?.release().catch(() => {}); wake.current = null; }, []);
  useEffect(() => {
    if (status !== "tracking") { wakeOff(); return; }
    void wakeOn();
    const vis = () => { if (document.visibilityState === "visible") { wake.current = null; void wakeOn(); } else if (rideRef.current) store(rideRef.current); };
    document.addEventListener("visibilitychange", vis);
    return () => document.removeEventListener("visibilitychange", vis);
  }, [status, wakeOn, wakeOff]);

  // The clock.
  useEffect(() => {
    if (status !== "tracking") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [status]);

  // GPS while the ride is open (paused too, so the dot is ready when they go again).
  useEffect(() => {
    if (!active) return;
    if (!("geolocation" in navigator)) return;
    const onPos = (p: GeolocationPosition) => {
      const { latitude: lat, longitude: lng, accuracy, speed: sp } = p.coords;
      lastPos.current = { lat, lng };
      const r = rideRef.current;
      if (!r || r.status !== "tracking") return;
      if (accuracy > MAX_ACCURACY_M) { setGpsMsg(`Weak GPS signal (about ${Math.round(accuracy)} m). Keep going: it usually gets better in the open.`); return; }
      setGpsMsg(null);
      const t = Math.max(p.timestamp || Date.now(), r.pts.length ? need(r.pts[r.pts.length - 1], "r.pts[r.pts.length - 1]")[2] + 1 : 0);
      const last = r.pts[r.pts.length - 1];
      if (last && last[0] === lng && last[1] === lat && t - last[2] < 5000) return;
      const pt: Pt = [lng, lat, t];
      if (last && !r.breaks.includes(r.pts.length)) {
        const dt = (t - last[2]) / 1000;
        setSpeed(sp != null && sp >= 0 ? sp : dt > 0 ? haversine(last, pt) / dt : 0);
      }
      r.pts.push(pt);
      r.accSum += accuracy; r.accN += 1;
      update(r, Date.now() - lastStore.current > 5000);
    };
    const onErr = (e: GeolocationPositionError) => {
      setGpsMsg(e.code === e.PERMISSION_DENIED
        ? "Location is turned off for HorseGPT. Turn it on in your phone's settings (Settings, then Privacy, then Location), then come back."
        : "Looking for GPS signal… Your time keeps running.");
    };
    const opts: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 };
    const w = navigator.geolocation.watchPosition(onPos, onErr, opts);
    // Some phones stop sending updates while standing still; ask again every 10 s.
    const poll = setInterval(() => navigator.geolocation.getCurrentPosition(onPos, () => {}, opts), 10_000);
    return () => { navigator.geolocation.clearWatch(w); clearInterval(poll); };
  }, [active, update]);

  // Safety check-in: send the position every minute while the ride is open.
  useEffect(() => {
    if (!checkin || !active) return;
    const send = () => { const p = lastPos.current; if (p) void safetyPingAction(p.lat, p.lng).catch(() => {}); };
    const first = setTimeout(send, 3000);
    const t = setInterval(send, PING_MS);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [checkin, active]);

  // Fall alert: a hard hit then lying still for about 30 s (only with a check-in, so someone can be told).
  useEffect(() => {
    if (!checkin || status !== "tracking") return;
    const st = newFallState();
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x == null || a.y == null || a.z == null) return;
      if (fallStep(st, Math.hypot(a.x, a.y, a.z), e.timeStamp || performance.now())) setFallLeft((v) => v ?? 30);
    };
    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
  }, [checkin, status]);

  const sendHelp = useCallback(async () => {
    setFallLeft(null);
    const p = lastPos.current;
    let r: FormResult;
    try { r = await safetyAlertAction(p?.lat ?? null, p?.lng ?? null); } catch { r = { ok: false, message: "No signal: the alert didn't go out. If you're hurt, call 911." }; }
    setAlertMsg(r);
  }, []);

  useEffect(() => {
    if (fallLeft === null) return;
    if (fallLeft <= 0) { const t = setTimeout(() => void sendHelp(), 0); return () => clearTimeout(t); }
    const t = setTimeout(() => setFallLeft((v) => (v === null ? null : v - 1)), 1000);
    return () => clearTimeout(t);
  }, [fallLeft, sendHelp]);

  // ---- buttons ----
  const start = async () => {
    setResult(null); setResumed(false); setAlertMsg(null);
    const dm = (globalThis as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent;
    if (checkin && dm?.requestPermission) { try { await dm.requestPermission(); } catch { /* fall alert just won't run */ } }
    const t = Date.now();
    update({ v: 1, clientRef: uuid(), status: "tracking", startedAt: t, activeMs: 0, resumedAt: t, pts: [], breaks: [], accSum: 0, accN: 0 });
    setNow(t);
    setGpsMsg("geolocation" in navigator ? "Finding you… Stay outside for the best signal." : "This browser can't use GPS. Try Chrome or Safari on your phone. Your time still runs.");
  };
  const pause = () => {
    const r = rideRef.current; if (!r) return;
    const t = Date.now();
    r.activeMs += r.resumedAt ? t - r.resumedAt : 0; r.resumedAt = null; r.status = "paused";
    setSpeed(0); update(r);
  };
  const resume = () => {
    const r = rideRef.current; if (!r) return;
    r.status = "tracking"; r.resumedAt = Date.now(); if (r.pts.length) r.breaks.push(r.pts.length);
    setNow(Date.now()); update(r);
  };
  const finish = () => {
    const r = rideRef.current; if (!r) return;
    const t = Date.now();
    if (r.resumedAt) r.activeMs += t - r.resumedAt;
    r.resumedAt = null; r.status = "finished"; setSpeed(0); update(r);
  };
  const discard = () => { update(null); setConfirmDiscard(false); setResult(null); setGpsMsg(null); };

  const save = async (fd: FormData) => {
    const r = rideRef.current; if (!r) return;
    setSaving(true);
    let res: FormResult;
    try {
      res = await saveTrackedRideAction({
        clientRef: r.clientRef, startedAt: r.startedAt, endedAt: Date.now(), activeMs: r.activeMs, breaks: r.breaks,
        route: { type: "LineString", coordinates: r.pts }, accuracyM: r.accN ? r.accSum / r.accN : null,
        horse: String(fd.get("horse") ?? ""), kind: String(fd.get("kind") ?? "ride"), how: String(fd.get("how") ?? ""), notes: String(fd.get("notes") ?? ""),
        links: String(fd.get("links") ?? "[]"), ridingFor: String(fd.get("ridingFor") ?? ""), billable: fd.get("billable") === "on",
        rate: String(fd.get("rate") ?? ""), ratePer: String(fd.get("ratePer") ?? ""),
      });
    } catch { res = { ok: false, message: "No signal, so the ride isn't saved yet. It's kept on this phone: tap Save again when you're back online." }; }
    setSaving(false);
    setResult(res);
    if (res?.ok && res.id) { update(null); router.push(`/ride/${res.id}?saved=1`); }
  };

  // ---- numbers ----
  const elapsed = ride ? ride.activeMs + (ride.status === "tracking" && ride.resumedAt ? Math.max(0, now - ride.resumedAt) : 0) : 0;
  const stats = ride ? rideStats(ride.pts, ride.breaks) : null;
  const last = ride?.pts[ride.pts.length - 1];

  return (
    <div className="mx-auto grid max-w-xl gap-4">
      {resumed && active && <p role="status" className="notice">We picked your ride up where it left off. Your time and route are safe.</p>}
      {checkin && (
        <p className="rounded-[12px] border border-[#BFDDD8] bg-teal-soft px-3 py-2 text-[15px] text-teal-dark max-[300px]:text-[13px]">
          Check-in on: your watchers get your location every minute{status === "tracking" ? " and a fall alert is on" : ""}. Back by {new Date(checkin.backAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.
        </p>
      )}

      <section aria-label="Ride numbers" className="grid grid-cols-2 gap-3 rounded-[16px] border border-line bg-card p-4 max-[300px]:grid-cols-1 max-[300px]:p-2">
        <Stat big label="Time" value={clock(elapsed)} />
        <Stat big label="Distance" value={distWords(stats?.distanceM ?? 0, units)} />
        <Stat label="Speed now" value={speedWords(status === "tracking" ? speed : 0, units)} />
        <Stat label="Average" value={speedWords(stats?.avgMps ?? 0, units)} />
      </section>

      <div aria-live="polite" className="min-h-0">
        {status === "paused" && <p className="font-semibold">Paused. Tap Resume when you ride on.</p>}
        {gpsMsg && active && <p className="text-[15px] text-muted">{gpsMsg}</p>}
      </div>

      {status === "idle" && (
        <Button variant="primary" className="min-h-20 w-full text-[22px] md:min-h-20" onClick={start}>Start ride</Button>
      )}
      {status === "tracking" && (
        <div className="grid grid-cols-2 gap-3 max-[300px]:grid-cols-1">
          <Button variant="secondary" className="min-h-20 text-[20px] md:min-h-20" onClick={pause}>Pause</Button>
          <Button variant="primary" className="min-h-20 text-[20px] md:min-h-20" onClick={finish}>Finish</Button>
        </div>
      )}
      {status === "paused" && (
        <div className="grid grid-cols-2 gap-3 max-[300px]:grid-cols-1">
          <Button variant="primary" className="min-h-20 text-[20px] md:min-h-20" onClick={resume}>Resume</Button>
          <Button variant="secondary" className="min-h-20 text-[20px] md:min-h-20" onClick={finish}>Finish</Button>
        </div>
      )}
      {checkin && active && (
        <Button variant="danger" className="min-h-16 w-full text-[19px]" onClick={() => void sendHelp()}>I need help</Button>
      )}
      {alertMsg && <SentNote result={alertMsg} />}

      {ride && ride.pts.length > 0 && (
        <section aria-label="Route so far" className="grid gap-2 max-[300px]:hidden">
          <RouteSvg coords={ride.pts} label={`Route so far: ${distWords(stats?.distanceM ?? 0, units)}. Start is the ring, where you are now is the dot.`} small />
          {last && <a href={mapsLink(last[1], last[0])} target="_blank" rel="noopener noreferrer" className="justify-self-start text-[15px]">Open where I am in maps</a>}
        </section>
      )}

      {status === "finished" && ride && (
        <form action={save} className="grid gap-4 rounded-[16px] border border-line bg-card p-4">
          <h2>Save this ride</h2>
          <p className="text-muted">{clock(ride.activeMs)} riding · {distWords(stats?.distanceM ?? 0, units)} · top speed {speedWords(stats?.maxMps ?? 0, units)}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="field">
              <label htmlFor={`${id}-horse`}>Main horse</label>
              <Select id={`${id}-horse`} name="horse" defaultValue={horses[0]?.id ?? ""}>
                {horses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                <option value="">No horse picked</option>
              </Select>
            </div>
            <div className="field">
              <label htmlFor={`${id}-kind`}>Kind of ride</label>
              <Select id={`${id}-kind`} name="kind" defaultValue="ride">
                <option value="ride">Ride</option>
                <option value="trail">Trail ride</option>
              </Select>
            </div>
          </div>
          <HowPicker />
          <RideExtras />
          <div className="field">
            <label htmlFor={`${id}-notes`}>Notes (optional)</label>
            <TextArea id={`${id}-notes`} name="notes" maxLength={4000} />
          </div>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant="primary" icon="check" disabled={saving}>{saving ? "Saving…" : "Save ride"}</Button>
            {!confirmDiscard
              ? <Button variant="ghost" onClick={() => setConfirmDiscard(true)}>Throw this ride away</Button>
              : <Button variant="danger" onClick={discard}>Yes, throw it away</Button>}
          </div>
          <FormNote result={result} />
        </form>
      )}

      {status === "idle" && (
        <div className="grid gap-2 text-[15px] text-muted max-[300px]:hidden">
          <p>Your phone keeps the ride even if the signal drops or the screen turns off. Keep HorseGPT open for the most accurate route.</p>
          {!checkin && <p>Riding alone? <Link href="/ride/safety">Start a safety check-in</Link> first, so people you pick can see where you are and get a fall alert.</p>}
          <p><Link href="/ride/log">Log a ride by hand instead</Link></p>
        </div>
      )}

      {fallLeft !== null && (
        <div role="alertdialog" aria-modal="true" aria-labelledby={`${id}-fall`} aria-describedby={`${id}-fall-d`}
          className="fixed inset-0 z-[80] grid place-items-center bg-[#14201F]/85 p-4">
          <div className="grid w-full max-w-md gap-4 rounded-[20px] bg-card p-6 text-center">
            <h2 id={`${id}-fall`} className="text-[26px]">Are you OK?</h2>
            <p id={`${id}-fall-d`} className="text-[17px]">We&apos;ll alert your watchers with your location in <span className="num text-[28px] font-bold" aria-live="assertive">{fallLeft}</span> seconds.</p>
            <Button variant="primary" className="min-h-20 text-[22px]" autoFocus onClick={() => setFallLeft(null)}>I&apos;m OK</Button>
            <Button variant="danger" className="min-h-14" onClick={() => void sendHelp()}>Send help now</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="grid gap-0.5">
      <span className="text-[14px] font-semibold text-muted">{label}</span>
      <span className={`num font-bold leading-tight ${big ? "text-[34px] max-[300px]:text-[26px]" : "text-[20px]"}`}>{value}</span>
    </div>
  );
}
