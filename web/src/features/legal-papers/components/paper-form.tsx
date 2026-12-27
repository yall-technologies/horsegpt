"use client";
import { useActionState, useRef, useState } from "react";
import { keepTyped } from "@core/ui/keep-typed";
import { Button } from "@core/ui";
import { US_STATES } from "@core/config/states";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { paperSaveAction } from "../actions/paper-save-action";
import { BOXES } from "../config/limits";
import { inBox, type Facts, type PaperField, type Template } from "../domain/template";

export type HorseChoice = { id: string; name: string; words: string };
const HORSE = "horse";
/** The boxes of one contract. Picking a horse writes its facts in the horse box, where they can be changed. */
export function PaperForm({ template: t, horses, paper, horse, facts }: { template: Template; horses: HorseChoice[]; paper?: string; horse?: string; facts: Facts }) {
  const [r, run, pending] = useActionState(paperSaveAction, null);
  const [picked, setPicked] = useState(horse ?? "");
  const [typed, setTyped] = useState<Record<string, string>>(() => {
    const first = horses.find((h) => h.id === horse);
    return Object.fromEntries(t.fields.map((f) => [f.key, inBox(f, facts) || (f.key === HORSE && first ? first.words : "")]));
  });
  const auto = useRef(typed[HORSE] ?? "");
  const put = (k: string, v: string) => setTyped((was) => ({ ...was, [k]: v }));
  const pick = (id: string) => {
    setPicked(id);
    const words = horses.find((h) => h.id === id)?.words ?? "";
    // words the member typed themselves are never written over
    if (!typed[HORSE] || typed[HORSE] === auto.current) { put(HORSE, words); auto.current = words; }
  };
  return (
    <form action={run} onSubmit={keepTyped(run)} className="grid gap-4">
      <input type="hidden" name="template" value={t.key} />
      {paper && <input type="hidden" name="paper" value={paper} />}
      {t.horse !== "none" && horses.length > 0 && (
        <Field label="Pick your horse" htmlFor="paper-pick" hint="Fills in the horse from its page. Leave it empty to describe a horse in your own words.">
          <Select id="paper-pick" name="horse" value={picked} onChange={(e) => pick(e.target.value)} aria-describedby="paper-pick-hint"><option value="">No horse picked</option><HorseOptions horses={horses} /></Select>
        </Field>)}
      {t.fields.map((f) => <PaperBox key={f.key} f={f} value={typed[f.key] ?? ""} onChange={(v) => put(f.key, v)} />)}
      <div><Button type="submit" disabled={pending}>Save and read it</Button></div>
      <FormNote result={r} />
    </form>
  );
}

function PaperBox({ f, value, onChange }: { f: PaperField; value: string; onChange: (v: string) => void }) {
  const id = `paper-${f.key}`, hint = [f.hint, !f.required && "You can leave this empty."].filter(Boolean).join(" ");
  const same = { id, name: `f_${f.key}`, value, "aria-describedby": hint ? `${id}-hint` : undefined };
  return (
    <Field label={f.type === "money" ? `${f.label} ($)` : f.label} htmlFor={id} hint={hint || undefined}>
      {f.type === "long" ? <TextArea {...same} maxLength={BOXES.long} onChange={(e) => onChange(e.target.value)} />
        : f.type === "state" ? <Select {...same} onChange={(e) => onChange(e.target.value)}><option value="">Pick a state</option>{US_STATES.map(([code, name]) => <option key={code} value={name}>{name}</option>)}</Select>
        : <TextInput {...same} type={f.type === "date" ? "date" : "text"} inputMode={f.type === "money" ? "decimal" : f.type === "number" ? "numeric" : undefined} maxLength={f.type === "date" ? undefined : BOXES.line} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}
