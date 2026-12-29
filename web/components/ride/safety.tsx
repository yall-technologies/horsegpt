"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useId, useRef, useState, type ReactNode } from "react";
import type { FormResult } from "@/app/(app)/ride/actions";
import { safetyAlertAction, safetyDoneAction, safetyStartAction } from "@/app/(app)/ride/actions-safety";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { SentNote } from "./note";
import { PhoneTime } from "./phone-time";
import { forgetStartKey, startTry } from "./start-key";
import { Button, ButtonLink } from "@core/ui/button";
import { HorseOptions } from "@/components/horses/horse-options";

const NO_SIGNAL: FormResult = { ok: false, message: "No signal. Nothing was sent: try again." };
// The answer was lost, so the phone can't know. A second tap is safe: every try carries the same key.
const START_UNKNOWN: FormResult = { ok: false, message: "No signal. Your check-in may have started. Tap Start check-in again to be sure: it won't start twice." };
type Person = { user_id: string; display_name: string; why: string };

// React empties a form after each send. If the check-in didn't start, the picks on screen must still be the ones sent next.
// React's own onReset is switched off at that moment, so this listens on the form itself.
const keep = (e: Event) => e.preventDefault();
function keepPicks(form: HTMLFormElement) {
  form.addEventListener("reset", keep);
  return () => form.removeEventListener("reset", keep);
}

export function SafetyStart({ people, horses }: { people: Person[]; horses: { id: string; name: string }[] }) {
  const router = useRouter();
  const [result, action, pending] = useActionState<FormResult, FormData>(async (p, fd) => {
    // Two early taps are both kept and sent one after the other. A second check-in would leave the first one running with no one to end it.
    if (p?.ok) return p;
    // The typed time is this phone's time, and the server may never have been told this phone's zone.
    fd.set("tz", Intl.DateTimeFormat().resolvedOptions().timeZone);
    const { key, number } = startTry();
    fd.set("key", key);
    fd.set("try", number);
    let r: FormResult;
    try { r = await safetyStartAction(p, fd); } catch { r = START_UNKNOWN; }
    if (r?.ok) { forgetStartKey(); router.refresh(); }
    return r;
  }, null);
  const [picked, setPicked] = useState<string[]>([]);
  const [inH, setInH] = useState("2");
  const id = useId();
  return (
    <form ref={keepPicks} action={action} className="grid gap-5">
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">When will you be back?</legend>
        <div className="flex flex-wrap gap-2">
          {[["1", "In 1 hour"], ["2", "In 2 hours"], ["3", "In 3 hours"], ["5", "In 5 hours"], ["", "At a time"]].map(([v = "", label]) => (
            <label key={label} className={`inline-flex min-h-12 cursor-pointer items-center rounded-[12px] border-[1.5px] px-4 font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal ${inH === v ? "border-teal bg-teal text-white" : "border-line bg-card text-ink"}`}>
              <input type="radio" name="in" value={v} checked={inH === v} onChange={() => setInH(v)} className="sr-only" />{label}
            </label>
          ))}
        </div>
        {inH === "" && (
          <Field label="Back by" htmlFor={`${id}-back`} className="max-w-xs">
            <TextInput id={`${id}-back`} name="back" type="time" required />
          </Field>
        )}
      </fieldset>
      {horses.length > 0 && (
        <Field label="Horse (optional)" htmlFor={`${id}-horse`} className="max-w-md">
          <Select id={`${id}-horse`} name="horse" defaultValue="">
            <option value="">Not saying</option>
            <HorseOptions horses={horses} />
          </Select>
        </Field>
      )}
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Who should watch over you? <span className="font-normal text-muted">({picked.length} of up to 10 picked)</span></legend>
        {people.length === 0 ? (
          <p className="text-muted">No one to pick yet. Find people with the search above, or follow members you ride with.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2" aria-label="People you can pick">
            {people.map((p) => {
              const on = picked.includes(p.user_id);
              return (
                <li key={p.user_id}>
                  <label className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-[12px] border-[1.5px] p-3 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-teal ${on ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
                    <input type="checkbox" name="watcher" value={p.user_id} checked={on} className="h-5 w-5 accent-[#095751]"
                      disabled={!on && picked.length >= 10}
                      onChange={(e) => setPicked((xs) => (e.target.checked ? [...xs, p.user_id] : xs.filter((x) => x !== p.user_id)))} />
                    <span className="grid"><span className="font-semibold long-text">{p.display_name}</span><span className="text-[14px] text-muted">{p.why}</span></span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>
      <div><Button type="submit" variant="primary" icon="shield" disabled={pending}>{pending ? "Starting…" : "Start check-in"}</Button></div>
      {/* Neither "Saved" nor "Not saved" is known here, so this line stands without either. */}
      {result === START_UNKNOWN
        ? <p role="status" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{START_UNKNOWN?.message}</p>
        : <FormNote result={result} />}
    </form>
  );
}

/** The rider's call for help. One alert is on its way at a time, and it can always be tried again. */
function useHelp(checkin: string | null) {
  const [alert, setAlert] = useState<FormResult>(null);
  // A new check-in starts clean: how an earlier call for help went is not about this ride, and must not come back when it ends.
  const [seen, setSeen] = useState(checkin);
  if (seen !== checkin) { setSeen(checkin); if (checkin) setAlert(null); }
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const help = () => {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    let gone = false;
    const send = async (lat: number | null, lng: number | null) => {
      if (gone) return;
      gone = true;
      let result: FormResult;
      try { result = await safetyAlertAction(lat, lng); } catch { result = { ok: false, message: "No signal: the alert didn't go out. If you're hurt, call 911." }; }
      busy.current = false;
      setAlert(result); setSending(false);
    };
    if (!("geolocation" in navigator)) { void send(null, null); return; }
    // The phone's own time limit doesn't run while it waits for a yes to use the location, so an unanswered question can't hold the alert back.
    setTimeout(() => void send(null, null), 10_000);
    navigator.geolocation.getCurrentPosition((p) => void send(p.coords.latitude, p.coords.longitude), () => void send(null, null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 });
  };
  return { alert, sending, help };
}

/** The running check-in, or the form to start one. The call for help is kept here, so its answer still shows if the check-in ends meanwhile. */
export function SafetyNow({ backAt, late, children }: { backAt: string | null; late: boolean; children: ReactNode }) {
  const { alert, sending, help } = useHelp(backAt);
  if (backAt) return <SafetyActive backAt={backAt} late={late} help={help} sending={sending} alert={alert} />;
  return (
    <>
      {sending && <p role="status" className="font-semibold">Sending your call for help…</p>}
      {alert && !alert.ok && <SentNote result={alert} />}
      {children}
    </>
  );
}

function SafetyActive({ backAt, late, help, sending, alert }: { backAt: string; late: boolean; help: () => void; sending: boolean; alert: FormResult }) {
  const router = useRouter();
  const [done, doneAction, ending] = useActionState<FormResult, FormData>(async (p, fd) => {
    let r: FormResult;
    try { r = await safetyDoneAction(p, fd); } catch { r = NO_SIGNAL; }
    if (r?.ok) router.refresh();
    return r;
  }, null);
  return (
    <div className="grid gap-4">
      {/* The buttons come first. The time, and Spanish words, arrive a moment after the page and can take another line:
          above the buttons they would push "I need help" under a finger aimed at "I'm back safe". */}
      <div className="grid gap-3 sm:grid-cols-2">
        {/* A form, not a plain button: a tap made before the page's scripts arrive is kept and sent once they do.
            Neither way runs inside React's form step: "Sending…" would wait there until "I'm back safe" has its answer. */}
        <form action={() => queueMicrotask(help)} onSubmit={(e) => { e.preventDefault(); help(); }} className="grid"><Button type="submit" variant="danger" className="min-h-20 text-[22px]" disabled={sending}>{sending ? "Sending…" : "I need help"}</Button></form>
        <form action={doneAction} className="grid"><Button type="submit" variant="primary" className="min-h-20 text-[20px]" disabled={ending}>{ending ? "Finishing…" : "I'm back safe"}</Button></form>
      </div>
      <SentNote result={alert} />
      {done && <FormNote result={done} />}
      <p className="text-[18px]">
        <span className="block font-semibold">Check-in is on.</span>
        <span className="block">Back by <PhoneTime iso={backAt} day />.</span>
        {late && <span className="block font-semibold text-error">You&apos;re past your time: your watchers have been told.</span>}
      </p>
      <p className="flex flex-wrap items-center gap-2">
        <ButtonLink href="/ride/track" variant="secondary" icon="pin">Open the GPS tracker</ButtonLink>
        <span className="text-[15px] text-muted">While it runs, your location goes to your watchers every minute.</span>
      </p>
      <p className="text-[15px]">If you&apos;re hurt, call <a href="tel:911">911</a> as well.</p>
      <p className="sr-only"><Link href="/ride">Back to Riding</Link></p>
    </div>
  );
}
