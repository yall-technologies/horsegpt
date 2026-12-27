"use client";
import { useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { Button, buttonClass } from "@core/ui/button";
import { handOffLines, handOffText, webAddress } from "../domain/hand-off";

export type HandOffHorse = { id: string; label: string; registration: string | null; foalYear: number | null };

/** Everything another show's entry form will ask, ready to copy. Nothing is sent from here. */
export function HandOff({ show, dates, horses, url }: { show: string; dates: string; horses: HandOffHorse[]; url?: string | null }) {
  const [pick, setPick] = useState(horses[0]?.id ?? "");
  const [typed, setTyped] = useState("");
  const [className, setClassName] = useState("");
  const [rider, setRider] = useState("");
  const [note, setNote] = useState("");
  const horse = horses.find((h) => h.id === pick);
  const lines = handOffLines({ rider, horse: horse?.label ?? typed, className, show, dates, registration: horse?.registration, foalYear: horse?.foalYear });
  const address = webAddress(url);
  const copy = async (words: string, done: string) => {
    try {
      await navigator.clipboard.writeText(words);
      setNote(done);
    } catch {
      setNote("Copying didn't work here. Press and hold the words to copy them.");
    }
  };
  return (
    <div className="grid gap-3">
      <div className="grid gap-3 md:grid-cols-3">
        {horses.length > 0 && <Field label="Horse" htmlFor="ho-horse"><Select id="ho-horse" value={pick} onChange={(e) => setPick(e.target.value)}><HorseOptions horses={horses.map((h) => ({ id: h.id, name: h.label }))} /><option value="">Another horse (type the name)</option></Select></Field>}
        {!horse && <Field label="Horse's name" htmlFor="ho-name"><TextInput id="ho-name" value={typed} maxLength={120} autoComplete="off" onChange={(e) => setTyped(e.target.value)} /></Field>}
        <Field label="Class" htmlFor="ho-class"><TextInput id="ho-class" value={className} maxLength={120} autoComplete="off" onChange={(e) => setClassName(e.target.value)} /></Field>
        <Field label="Rider" htmlFor="ho-rider"><TextInput id="ho-rider" value={rider} maxLength={120} onChange={(e) => setRider(e.target.value)} /></Field>
      </div>
      <ul className="grid gap-1">
        {lines.map((l) => (
          <li key={l.label} className="flex flex-wrap items-center gap-2 rounded-[12px] bg-side px-4 py-1.5">
            <p className="min-w-0 flex-1 long-text">{l.label}: <strong>{l.value}</strong></p>
            <Button size="sm" variant="ghost" onClick={() => copy(l.value, `${l.label} copied.`)}>Copy<span className="sr-only"> {l.label}</span></Button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => copy(handOffText(lines), "All copied.")}>Copy all</Button>
        {address && <a href={address} target="_blank" rel="noopener noreferrer" className={buttonClass("primary", "sm")}>Open the show&apos;s entry page</a>}
      </div>
      <p role="status" className="text-[15px] font-semibold">{note}</p>
      <p className="text-[15px] text-muted">HorseGPT can&apos;t send this entry for you. Enter on their site, then tap I entered this show below.</p>
    </div>
  );
}
