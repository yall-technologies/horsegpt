"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { PENDING_DAYS } from "@/lib/community-core";
import { parseDate, parseMoney, parsePlace, parseTime, type ResultDraft } from "@/lib/csv-results";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { Field, TextInput } from "@/components/care/fields";
import { TrustChip } from "@/components/records/trust-chip";

// Type one result. Without a photo it comes in as T5 (unproven) and stays out of leaderboards and sire
// numbers until proof is added; with a photo of the posted results it's T4.
export function TypedResult({ eventName }: { eventName?: string | null }) {
  const id = useId();
  const [proof, setProof] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "").trim();
    const place = parsePlace(s("place"));
    const time = parseTime(s("time"));
    const money = parseMoney(s("money"));
    const date = parseDate(s("date"));
    if (!s("horse")) return setError("Add the horse's name.");
    if (!s("event")) return setError("Add the event name.");
    if (!date) return setError("Add the date of the run.");
    if (!place) return setError("The placing should be a number, like 2 or T-3.");
    if (!time.ok) return setError("The time should be a number, like 15.234, or NT.");
    if (money != null && (Number.isNaN(money) || money < 0)) return setError("The money should be an amount, like 450.");
    const row: ResultDraft = {
      line: 1, horse: s("horse").toUpperCase(), rider: s("rider") || null, owner: null, place: place.place, tie: place.tie, time: time.time,
      money: money == null || Number.isNaN(money) ? null : money, className: s("class") || null, division: s("division") || null, date, event: s("event"),
      sire: null, dam: null, regNo: null,
    };
    const body = new FormData();
    body.set("method", "typed");
    body.set("event", JSON.stringify({ id: null, name: row.event, date }));
    body.set("rows", JSON.stringify([row]));
    if (proof) body.set("file", proof, proof.name);
    setBusy(true);
    try {
      const res = await fetch("/api/community/results", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error ?? "That didn't save. Try again.");
      else setDone(true);
    } catch {
      setError("That didn't save. Check your signal and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div role="status" aria-live="polite" className="grid gap-2 rounded-[16px] border border-[#B9D8BF] bg-ok-soft p-4">
        <p className="flex items-center gap-2 text-[18px] font-semibold"><Icon name="check" className="text-ok" />Result added</p>
        <p>Pending for {PENDING_DAYS} days, then official unless disputed. {proof ? "Your photo is kept as proof." : "Add a photo of the posted results any time so it counts in leaderboards."}</p>
        <p className="flex flex-wrap gap-4"><Link href="/claims?tab=added">See it in My claims</Link><button type="button" className="font-semibold text-teal-dark underline underline-offset-4" onClick={() => { setDone(false); setProof(null); }}>Add another</button></p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Horse" htmlFor={`${id}-h`}><TextInput id={`${id}-h`} name="horse" required autoComplete="off" /></Field>
        <Field label="Rider" htmlFor={`${id}-r`}><TextInput id={`${id}-r`} name="rider" autoComplete="off" /></Field>
        <Field label="Event" htmlFor={`${id}-e`}><TextInput id={`${id}-e`} name="event" defaultValue={eventName ?? ""} required /></Field>
        <Field label="Date" htmlFor={`${id}-d`}><TextInput id={`${id}-d`} name="date" type="date" required /></Field>
        <Field label="Class" htmlFor={`${id}-c`}><TextInput id={`${id}-c`} name="class" placeholder="Open 4D" /></Field>
        <Field label="Division" htmlFor={`${id}-v`}><TextInput id={`${id}-v`} name="division" placeholder="2D" /></Field>
        <Field label="Placing" htmlFor={`${id}-p`}><TextInput id={`${id}-p`} name="place" inputMode="numeric" placeholder="2" /></Field>
        <Field label="Time" htmlFor={`${id}-t`}><TextInput id={`${id}-t`} name="time" inputMode="decimal" placeholder="15.234" /></Field>
        <Field label="Money" htmlFor={`${id}-m`}><TextInput id={`${id}-m`} name="money" inputMode="decimal" placeholder="450" /></Field>
      </div>
      <Field label="Proof (optional photo of the posted results)" htmlFor={`${id}-pf`}>
        <input id={`${id}-pf`} type="file" accept="image/*,application/pdf,.heic,.heif" onChange={(e) => setProof(e.target.files?.[0] ?? null)}
          className="block w-full text-[15px] file:mr-3 file:min-h-12 file:rounded-[12px] file:border-[1.5px] file:border-line file:bg-card file:px-4 file:font-semibold file:text-ink hover:file:bg-soft" />
      </Field>
      <p className="flex flex-wrap items-center gap-2 rounded-[12px] bg-side px-3.5 py-3 text-[15px]">
        Shows as {proof ? <TrustChip level={4} /> : <TrustChip level={5} />}
        {proof ? "because it has proof." : "until proof is added. It isn't counted in leaderboards or sire numbers until then."}
      </p>
      {error && <p role="alert" className="rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2 font-semibold">{error}</p>}
      <Button type="submit" variant="primary" disabled={busy} aria-busy={busy} className="w-full md:w-auto md:justify-self-start">{busy ? "Adding…" : "Add result"}</Button>
    </form>
  );
}
