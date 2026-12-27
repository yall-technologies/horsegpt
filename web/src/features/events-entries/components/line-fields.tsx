"use client";
import { money } from "@/lib/events-core";
import { Field, Select, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { canPick, lineNotes, needsRegNumber, needsRiderAge, REG_MAX, RIDER_AGE_MAX, type CartClass, type CartHorse, type Line } from "../domain/entry-lines";

/** The fields of one entry in the cart. A class can ask for more: the rider's age, the horse's registration number. */
export function LineFields({ l, first, title, classes, horses, edit, drop }: { l: Line; first: boolean; title: string | null; classes: CartClass[]; horses: CartHorse[]; edit: (p: Partial<Line>) => void; drop?: () => void }) {
  const c = classes.find((x) => x.id === l.classId);
  const horse = horses.find((h) => h.id === l.horse);
  const notes = lineNotes(l, c, horse);
  const id = (k: string) => (first ? `en-${k}` : `en-${k}-${l.key}`);
  return (
    <fieldset className={cx("grid gap-3", title && "rounded-[14px] border border-line p-3")}>
      {title && <legend className="px-1 font-semibold">{title}</legend>}
      <div className="grid items-start gap-3 md:grid-cols-2">
        <Field label="Class" htmlFor={id("class")}>
          <Select id={id("class")} required value={l.classId} onChange={(e) => edit({ classId: e.target.value })}>
            <option value="" disabled>Pick a class</option>
            {classes.map((x) => <option key={x.id} value={x.id} disabled={!canPick(x)}>{x.name} · {money(x.feeCents)}{canPick(x) ? "" : " · full"}</option>)}
          </Select>
        </Field>
        {horses.length > 0 && (
          <Field label="Horse" htmlFor={id("horse")} hint="Or pick Another horse and type its name.">
            <Select id={id("horse")} value={l.horse} onChange={(e) => edit({ horse: e.target.value })}><HorseOptions horses={horses.map((h) => ({ id: h.id, name: h.label }))} /><option value="">Another horse (type the name)</option></Select>
          </Field>
        )}
        {!l.horse && <Field label={horses.length ? "Another horse's name" : "Horse's name"} htmlFor={id("horse-name")} hint="As it should show on the draw."><TextInput id={id("horse-name")} maxLength={120} autoComplete="off" required={!horses.length} value={l.horseName} onChange={(e) => edit({ horseName: e.target.value })} /></Field>}
        <Field label="Rider" htmlFor={id("rider")} hint="As it should show on the draw."><TextInput id={id("rider")} maxLength={120} autoComplete="name" list="en-riders" aria-describedby={`${id("rider")}-hint`} value={l.rider} onChange={(e) => edit({ rider: e.target.value })} /></Field>
        {needsRiderAge(c) && (
          <Field label="Rider's age on show day" htmlFor={id("rider-age")}>
            <TextInput id={id("rider-age")} type="number" inputMode="numeric" min={0} max={RIDER_AGE_MAX} required value={l.riderAge} onChange={(e) => edit({ riderAge: e.target.value })} />
          </Field>
        )}
        {needsRegNumber(c, horse) && (
          <Field label="Registration number" htmlFor={id("reg")} hint={c?.registry ? `The horse's ${c.registry} number.` : "From the horse's registration papers."}>
            <TextInput id={id("reg")} maxLength={REG_MAX} autoComplete="off" required aria-describedby={`${id("reg")}-hint`} value={l.regNumber} onChange={(e) => edit({ regNumber: e.target.value })} />
          </Field>
        )}
        {c?.team && <Field label="You are the" htmlFor={id("role")}><Select id={id("role")} value={l.role} onChange={(e) => edit({ role: e.target.value })}><option value="">Not set</option><option value="header">Header</option><option value="heeler">Heeler</option></Select></Field>}
        <Field label="Start preference" htmlFor={id("pref")}><Select id={id("pref")} value={l.pref} onChange={(e) => edit({ pref: e.target.value })}><option value="none">No preference</option><option value="early">Early</option><option value="middle">Middle</option><option value="late">Late</option></Select></Field>
        <Field label="Note for the office (optional)" htmlFor={id("notes")}><TextInput id={id("notes")} maxLength={500} value={l.notes} onChange={(e) => edit({ notes: e.target.value })} /></Field>
      </div>
      {notes.length > 0 && <ul className="grid gap-0.5 text-[15px]" aria-label="Good to know">{notes.map((n) => <li key={n} className="flex gap-2"><Icon name="alert" size={16} className="mt-1 shrink-0 text-gold-ink" />{n}</li>)}</ul>}
      {drop && <Button variant="ghost" size="sm" className="justify-self-start" onClick={drop}>Take this entry out</Button>}
    </fieldset>
  );
}
