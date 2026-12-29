"use client";
import { useEffect, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { VITALS, type VitalRanges } from "@/lib/vitals-spec";
import { Button } from "@core/ui/button";
import { HorseOptions } from "@/components/horses/horse-options";

export type CardHorse = { id: string; name: string; ageWords: string; usual: { label: string; range: string; basis: string }[] };
const KEY = "hg-emergency-card";

// A one-page card to print and hang by the stall. The vet and hospital are typed here and stay on this device.
// "Normal numbers" come from the horse's own saved readings once there are 5; otherwise the textbook range for its age.
export function EmergencyCard({ horses, barn, ranges = VITALS }: { horses: CardHorse[]; barn: string; ranges?: VitalRanges }) {
  const [vet, setVet] = useState(""), [vetPhone, setVetPhone] = useState(""), [after, setAfter] = useState("");
  const [hosp, setHosp] = useState(""), [hospPhone, setHospPhone] = useState(""), [address, setAddress] = useState(barn), [contact, setContact] = useState("");
  const [horseId, setHorseId] = useState(horses[0]?.id ?? "");
  const [saved, setSaved] = useState<"" | "ok" | "fail">("");
  useEffect(() => {
    const t = setTimeout(() => { try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, string>;
      if (s.vet) setVet(s.vet); if (s.vetPhone) setVetPhone(s.vetPhone); if (s.after) setAfter(s.after);
      if (s.hosp) setHosp(s.hosp); if (s.hospPhone) setHospPhone(s.hospPhone); if (s.address) setAddress(s.address); if (s.contact) setContact(s.contact);
    } catch { /* nothing saved */ } }, 0);
    return () => clearTimeout(t);
  }, []);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ vet, vetPhone, after, hosp, hospPhone, address, contact })); return true; } catch { return false; /* storage full or blocked */ } };
  const horse = horses.find((h) => h.id === horseId) ?? null;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:items-start">
      <form className="grid gap-4 print:hidden" onSubmit={(e) => { e.preventDefault(); setSaved(save() ? "ok" : "fail"); }} aria-label="Emergency card details">
        <Field label="Horse" htmlFor="ec-horse">
          <Select id="ec-horse" value={horseId} onChange={(e) => setHorseId(e.target.value)}>{horses.length === 0 && <option value="">No horse yet</option>}<HorseOptions horses={horses} /></Select>
        </Field>
        <Field label="Vet name" htmlFor="ec-vet"><TextInput id="ec-vet" value={vet} onChange={(e) => setVet(e.target.value)} autoComplete="off" maxLength={80} onBlur={save} /></Field>
        <Field label="Vet phone" htmlFor="ec-vp"><TextInput id="ec-vp" type="tel" inputMode="tel" value={vetPhone} onChange={(e) => setVetPhone(e.target.value)} autoComplete="off" maxLength={30} onBlur={save} /></Field>
        <Field label="After-hours or backup vet phone" htmlFor="ec-af"><TextInput id="ec-af" type="tel" inputMode="tel" value={after} onChange={(e) => setAfter(e.target.value)} autoComplete="off" maxLength={30} onBlur={save} /></Field>
        <Field label="Nearest equine hospital" htmlFor="ec-h" hint="Type the name you want on the card"><TextInput id="ec-h" value={hosp} onChange={(e) => setHosp(e.target.value)} autoComplete="off" maxLength={100} onBlur={save} aria-describedby="ec-h-hint" /></Field>
        <Field label="Hospital phone" htmlFor="ec-hp"><TextInput id="ec-hp" type="tel" inputMode="tel" value={hospPhone} onChange={(e) => setHospPhone(e.target.value)} autoComplete="off" maxLength={30} onBlur={save} /></Field>
        <Field label="Barn address" htmlFor="ec-a"><TextInput id="ec-a" value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" maxLength={160} onBlur={save} /></Field>
        <Field label="Owner or emergency contact phone" htmlFor="ec-c"><TextInput id="ec-c" type="tel" inputMode="tel" value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="off" maxLength={30} onBlur={save} /></Field>
        <div className="flex flex-wrap gap-3"><Button type="submit" variant="primary">Save on this device</Button><Button type="button" icon="file" onClick={() => { save(); window.print(); }}>Print the card</Button></div>
        <p role="status" aria-live="polite" className="text-[14.5px] font-semibold">{saved === "ok" ? "Saved on this device." : saved === "fail" ? "Couldn't save on this device. Print the card instead." : ""}</p>
        <p className="text-[14.5px] text-muted">What you type stays on this device only. It is not sent anywhere.</p>
      </form>
      <section aria-label="Emergency card" className="rounded-[16px] border-2 border-ink bg-white p-5 print:border-black print:p-0">
        <h2 className="mb-3 text-[24px]">Horse emergency card</h2>
        <dl className="grid gap-2">
          <Row k="Horse" v={horse?.name ?? ""} />
          <Row k="Vet" v={[vet, vetPhone].filter(Boolean).join(", ")} />
          <Row k="After hours / backup" v={after} />
          <Row k="Nearest equine hospital" v={[hosp, hospPhone].filter(Boolean).join(", ")} />
          <Row k="Barn address" v={address} />
          <Row k="Owner contact" v={contact} />
        </dl>
        <h3 className="mb-1 mt-4 text-[19px]">{horse ? `${horse.name}'s normal numbers (${horse.ageWords})` : "Normal numbers"}</h3>
        {horse ? (
          <ul className="grid gap-1">{horse.usual.map((u) => <li key={u.label}><span className="font-semibold">{u.label}: </span>{u.range} <span className="text-[14.5px] text-muted">({u.basis})</span></li>)}</ul>
        ) : <p className="text-muted">Add a horse to fill this in.</p>}
        <h3 className="mb-1 mt-4 text-[19px]">Call the vet now if</h3>
        <ul className="grid list-disc gap-1 pl-5">
          <li>Temperature {ranges.temp.urgentHigh} °F or more, resting pulse over {ranges.pulse.urgentHigh}, or breathing over {ranges.resp.urgentHigh}</li>
          <li>Colic signs for more than 15 to 30 minutes</li>
          <li>Heavy bleeding, any puncture, or any eye injury</li>
          <li>Will not put weight on a leg, or is down and cannot get up</li>
        </ul>
        <p className="mt-3 text-[14.5px]">Say: who you are, where you are, which horse, what you see, and the numbers.</p>
      </section>
    </div>
  );
}
function Row({ k, v }: { k: string; v: string }) {
  return <div className="grid grid-cols-[150px_minmax(0,1fr)] gap-2 border-b border-line pb-1"><dt className="font-semibold">{k}</dt><dd className="long-text min-h-6">{v || <span className="text-muted print:text-black">______________________</span>}</dd></div>;
}
