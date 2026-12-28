"use client";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { FormNote } from "@/components/care/fields";
import { MS_PER_MINUTE } from "@core/config/units";
import { Button, ButtonLink } from "@core/ui/button";
import { safetyAlertAction } from "../../actions/safety-alert";
import { safetyDoneAction } from "../../actions/safety-done";
import { safetyExtendAction } from "../../actions/safety-extend";
import type { FormResult } from "../../data/action-shared";
import { MORE_TIME } from "../../domain/checkin-times";
import { SentNote } from "../ride/note";
import { NO_SIGNAL } from "./no-signal";

const FIX_WAIT_MS = 8000;

export function SafetyActive({ backAt, late }: { backAt: string; late: boolean }) {
  const router = useRouter();
  const [done, doneAction, ending] = useActionState<FormResult, FormData>(async (p, fd) => {
    let r: FormResult;
    try { r = await safetyDoneAction(p, fd); } catch { r = NO_SIGNAL; }
    if (r?.ok) router.refresh();
    return r;
  }, null);
  const [more, moreAction, adding] = useActionState<FormResult, FormData>(async (p, fd) => {
    let r: FormResult;
    try { r = await safetyExtendAction(p, fd); } catch { r = NO_SIGNAL; }
    if (r?.ok) router.refresh();
    return r;
  }, null);
  const [alert, setAlert] = useState<FormResult>(null);
  const [sending, setSending] = useState(false);
  const help = () => {
    setSending(true);
    const send = async (lat: number | null, lng: number | null) => {
      let r: FormResult;
      try { r = await safetyAlertAction(lat, lng); } catch { r = { ok: false, message: "No signal: the alert didn't go out. If you're hurt, call 911." }; }
      setAlert(r); setSending(false);
    };
    if (!("geolocation" in navigator)) { void send(null, null); return; }
    navigator.geolocation.getCurrentPosition((p) => void send(p.coords.latitude, p.coords.longitude), () => void send(null, null), { enableHighAccuracy: true, timeout: FIX_WAIT_MS, maximumAge: MS_PER_MINUTE });
  };
  return (
    <div className="grid gap-4">
      <p className="text-[18px]">
        <span className="font-semibold">Check-in is on.</span> Back by {new Date(backAt).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}.
        {late && <span className="font-semibold text-error"> You&apos;re past your time: your watchers have been told.</span>}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Button variant="danger" className="min-h-20 text-[22px]" onClick={help} disabled={sending}>{sending ? "Sending…" : "I need help"}</Button>
        <form action={doneAction} className="grid"><Button type="submit" variant="primary" className="min-h-20 text-[20px]" disabled={ending}>{ending ? "Finishing…" : "I'm back safe"}</Button></form>
      </div>
      <SentNote result={alert} />
      {done && <FormNote result={done} />}
      <form action={moreAction} className="flex flex-wrap items-center gap-2" aria-label="Running late">
        <span className="font-semibold">Running late?</span>
        {MORE_TIME.map((m) => <Button key={m.value} type="submit" name="more" value={m.value} disabled={adding}>{m.label}</Button>)}
      </form>
      <FormNote result={more} />
      <p className="flex flex-wrap items-center gap-2">
        <ButtonLink href="/ride/track" variant="secondary" icon="pin">Open the GPS tracker</ButtonLink>
        <span className="text-[15px] text-muted">While it runs, your location goes to your watchers.</span>
      </p>
      <p className="text-[15px]">If you&apos;re hurt, call <a href="tel:911">911</a> as well.</p>
    </div>
  );
}
