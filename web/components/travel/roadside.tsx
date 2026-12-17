"use client";
import { useState } from "react";
import { saveContactAction, type FormResult } from "@/app/(app)/travel/actions";
import { Field, TextInput } from "@/components/care/fields";
import { Button, Icon } from "@/components/ui";
import { Note, Submit, useKeepForm } from "./ui";

// "Share my location": reads the phone's GPS (works without signal), then copy it or send it by text.
export function ShareLocation() {
  const [state, setState] = useState<{ t: "idle" } | { t: "busy" } | { t: "ok"; text: string; acc: number } | { t: "error"; msg: string }>({ t: "idle" });
  const [copied, setCopied] = useState(false);
  const find = () => {
    setCopied(false);
    if (!navigator.geolocation) { setState({ t: "error", msg: "This phone or browser can't share location. Tell them the road and the nearest mile marker or exit." }); return; }
    setState({ t: "busy" });
    navigator.geolocation.getCurrentPosition((p) => {
      const lat = p.coords.latitude.toFixed(5), lng = p.coords.longitude.toFixed(5);
      setState({ t: "ok", acc: Math.round(p.coords.accuracy), text: `I need help with my horse trailer. I'm here: https://maps.google.com/?q=${lat},${lng} (GPS ${lat}, ${lng})` });
    }, (e) => setState({ t: "error", msg: e.code === 1
      ? "Location is turned off for this site. Turn it on in your phone's settings, or tell them the road and the nearest mile marker or exit."
      : "Couldn't find your location. Step out from under cover if it's safe, and try again." }), { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
  };
  return (
    <div className="grid gap-3">
      <Button variant="primary" icon="pin" onClick={find} disabled={state.t === "busy"} className="justify-self-start">
        {state.t === "busy" ? "Finding you…" : state.t === "ok" ? "Find me again" : "Share my location"}
      </Button>
      <div role="status" aria-live="polite">
        {state.t === "error" && <p className="error-box">{state.msg}</p>}
        {state.t === "ok" && (
          <div className="grid gap-2 rounded-[12px] border border-line bg-card p-3">
            <p className="long-text font-mono text-[15px]">{state.text}</p>
            {state.acc > 0 && <p className="text-[14.5px] text-muted">Accurate to about {state.acc} meters.</p>}
            <div className="flex flex-wrap gap-2">
              <a href={`sms:?&body=${encodeURIComponent(state.text)}`} className="btn btn-primary min-h-12 no-underline"><Icon name="send" size={18} />Text it</a>
              <Button size="sm" variant="secondary" icon={copied ? "check" : "copy"} onClick={async () => {
                try { await navigator.clipboard.writeText(state.text); setCopied(true); } catch { setCopied(false); }
              }}>{copied ? "Copied" : "Copy"}</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function AddContactForm() {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(saveContactAction, null);
  return (
    <details className="rounded-[12px] border border-line bg-card px-3 py-1">
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-teal">Add an emergency contact</summary>
      <form action={run} onSubmit={onSubmit} className="grid gap-3 py-2" key={s?.ok ? s.message : "f"}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Name" htmlFor="ec-name"><TextInput id="ec-name" name="name" required maxLength={80} /></Field>
          <Field label="Phone" htmlFor="ec-phone"><TextInput id="ec-phone" name="phone" type="tel" required maxLength={25} /></Field>
          <Field label="Who they are (optional)" htmlFor="ec-rel"><TextInput id="ec-rel" name="relation" maxLength={40} placeholder="Spouse, vet, barn" /></Field>
        </div>
        <Note result={s} />
        <Submit pending={pending} busy="Saving…" variant="secondary" icon="plus" className="justify-self-start">Save contact</Submit>
        <p className="text-[14.5px] text-muted">Only you can see these numbers.</p>
      </form>
    </details>
  );
}
