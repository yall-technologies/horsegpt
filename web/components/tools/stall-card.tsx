"use client";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { Field, Select, TextArea } from "@/components/care/fields";
import { Button } from "@/components/ui/button";
import { cardText, type CardContact, type CardData } from "@/lib/tools/stall-card";
import { PrintStyles } from "./print-styles";
import { DownloadQr, QrSvg } from "./qr";

type Vet = { id: string; name: string; business: string | null; phone: string | null; afterHours: string | null };

// The printable stall card. The member picks which contacts and which vet go on it and types allergies or notes.
// The QR code holds the card's text itself, so it reads with no internet. Choices are kept on this device.
export function StallCard({ horseId, base, contacts, vets }: {
  horseId: string; base: Omit<CardData, "contacts" | "vet" | "notes">; contacts: (CardContact & { id: string })[]; vets: Vet[];
}) {
  const id = useId();
  const key = `hg_stall_${horseId}`;
  const [picked, setPicked] = useState<string[]>(contacts.slice(0, 3).map((c) => c.id));
  const [vetId, setVetId] = useState(vets[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(key) ?? "null") as { picked?: string[]; vetId?: string; notes?: string } | null;
      if (s) { /* eslint-disable react-hooks/set-state-in-effect */
        if (Array.isArray(s.picked)) setPicked(s.picked.filter((p) => contacts.some((c) => c.id === p)));
        if (typeof s.vetId === "string" && (s.vetId === "" || vets.some((v) => v.id === s.vetId))) setVetId(s.vetId);
        if (typeof s.notes === "string") setNotes(s.notes);
      } /* eslint-enable react-hooks/set-state-in-effect */
    } catch { /* nothing saved */ }
  }, [key, contacts, vets]);
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify({ picked, vetId, notes })); } catch { /* private mode */ } }, [key, picked, vetId, notes]);

  const chosen = contacts.filter((c) => picked.includes(c.id));
  const vet = vets.find((v) => v.id === vetId) ?? null;
  const data: CardData = { ...base, contacts: chosen, vet: vet ? { name: vet.name, business: vet.business, phone: vet.phone, afterHours: vet.afterHours } : null, notes };
  const text = cardText(data);

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
      <PrintStyles />
      <div className="grid content-start gap-4" data-noprint>
        <p role="note" className="notice"><span className="font-semibold">Heads up: </span>a stall card shows phone numbers to anyone walking past the stall. Only put on numbers you&rsquo;re happy to share that way.</p>
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-semibold">Contacts on the card</legend>
          {contacts.length === 0 ? <p className="text-muted">No emergency contacts yet. <Link href="/tools/emergency">Add some</Link> first.</p>
            : contacts.map((c) => (
              <label key={c.id} className="flex min-h-11 items-center gap-3 rounded-[12px] border border-line bg-card px-3">
                <input type="checkbox" className="h-5 w-5 accent-[#095751]" checked={picked.includes(c.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((p) => p !== c.id))} />
                <span>{c.name}{c.relation ? ` (${c.relation})` : ""}: <span className="num">{c.phone}</span></span>
              </label>
            ))}
        </fieldset>
        <Field label="Vet" htmlFor={`${id}-v`} hint={vets.length ? undefined : "No vet saved yet. Add your vet under the horse's health and schedule, then they show up here."}>
          <Select id={`${id}-v`} value={vetId} onChange={(e) => setVetId(e.target.value)}>
            {vets.map((v) => <option key={v.id} value={v.id}>{v.name}{v.business ? `, ${v.business}` : ""}</option>)}
            <option value="">Don&rsquo;t show a vet</option>
          </Select>
        </Field>
        <Field label="Allergies and notes" htmlFor={`${id}-n`} hint="For example: No penicillin. Kicks when fed. Stays in if it storms.">
          <TextArea id={`${id}-n`} value={notes} maxLength={300} rows={3} onChange={(e) => setNotes(e.target.value)} aria-describedby={`${id}-n-hint`} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" icon="file" onClick={() => window.print()}>Print the card</Button>
          <DownloadQr text={text} fileName={`stall-card-${base.callName}`} level="L" />
        </div>
      </div>

      <article data-print data-testid="stall-card" aria-label={`Stall card for ${base.callName}`} className="grid content-start gap-3 rounded-[16px] border-2 border-ink bg-white p-5 text-ink">
        <header className="border-b-2 border-ink pb-2">
          <h2 className="text-[30px] font-bold leading-tight">{base.callName}</h2>
          {base.registeredName && base.registeredName !== base.callName && <p className="text-[17px]">{base.registeredName}</p>}
          <p className="text-[15px]">{[base.color, base.breed, base.sex, base.foalYear ? `foaled ${base.foalYear}` : null].filter(Boolean).join(" · ")}</p>
        </header>
        <section>
          <h3 className="text-[15px] font-bold uppercase tracking-wide">In an emergency call</h3>
          {chosen.length ? <ul>{chosen.map((c) => <li key={c.id} className="text-[17px]"><span className="font-semibold">{c.name}</span>{c.relation ? ` (${c.relation})` : ""}: <span className="num font-bold">{c.phone}</span></li>)}</ul> : <p className="text-muted">No contact picked.</p>}
        </section>
        {vet && (
          <section>
            <h3 className="text-[15px] font-bold uppercase tracking-wide">Vet</h3>
            <p className="text-[17px]"><span className="font-semibold">{vet.name}</span>{vet.business ? `, ${vet.business}` : ""}{vet.phone && <>: <span className="num font-bold">{vet.phone}</span></>}</p>
            {vet.afterHours && <p>After hours: <span className="num font-bold">{vet.afterHours}</span></p>}
          </section>
        )}
        {base.feeding.length > 0 && (
          <section><h3 className="text-[15px] font-bold uppercase tracking-wide">Feeding</h3><ul>{base.feeding.map((f, i) => <li key={i}>{f}</li>)}</ul></section>
        )}
        {base.medications.length > 0 && (
          <section><h3 className="text-[15px] font-bold uppercase tracking-wide">Medications</h3><ul>{base.medications.map((m, i) => <li key={i}>{m}</li>)}</ul></section>
        )}
        {notes.trim() && <section><h3 className="text-[15px] font-bold uppercase tracking-wide">Allergies and notes</h3><p className="text-[17px] font-semibold">{notes}</p></section>}
        <footer className="flex items-center gap-3 border-t-2 border-ink pt-3">
          <QrSvg text={text} label={`QR code with this card's text for ${base.callName}`} size={140} level="L" />
          <p className="text-[14px]">Scan with a phone camera to read this card, even with no signal.</p>
        </footer>
      </article>
    </div>
  );
}
