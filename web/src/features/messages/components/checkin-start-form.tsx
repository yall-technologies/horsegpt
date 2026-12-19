"use client";
import { useActionState, useState } from "react";
import type { FormState } from "../domain/form-state";
import { checkinStartAction } from "../actions/checkin-start-action";

// Start a Check In: who to alert, when I expect to be OK (this phone's clock), and where I'm going (optional).
export function CheckinStartForm({ contacts }: { contacts: { id: string; name: string }[] }) {
  const [s, run, pending] = useActionState<FormState, FormData>(checkinStartAction, {});
  const [at, setAt] = useState("");
  const iso = at && !Number.isNaN(Date.parse(at)) ? new Date(at).toISOString() : "";
  return (
    <form action={run} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <label className="grid gap-1 font-semibold">Who to alert if I don&rsquo;t check in
        <select name="contact" required className="input min-h-12 font-normal">
          <option value="">Pick someone you message</option>
          {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 font-semibold">I&rsquo;ll be OK by
        <input type="datetime-local" required value={at} onChange={(e) => setAt(e.target.value)} className="input min-h-12 font-normal" />
      </label>
      <input type="hidden" name="due_at" value={iso} />
      <label className="grid gap-1 font-semibold">Where I&rsquo;m going (optional)
        <input name="destination" maxLength={200} placeholder="Home barn, the show grounds…" className="input min-h-12 font-normal" />
      </label>
      <p className="text-[14.5px] text-muted">If you don&rsquo;t tap I&rsquo;m OK in time, they get one alert with your last known spot, even if your phone has no signal.</p>
      <button type="submit" disabled={pending} className="btn btn-primary min-h-12 justify-self-start">{pending ? "Starting…" : "Start Check In"}</button>
    </form>
  );
}
