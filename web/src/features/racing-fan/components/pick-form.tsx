"use client";
import { useId, useState } from "react";
import { Button } from "@core/ui/button";
import { Field, FormNote, TextInput } from "@/components/care/fields";
import { useLang } from "@core/i18n/client";
import { savePick } from "../actions/save-pick";
import { FIELD_SHOWN, NOTE_MAX, PODIUM } from "../config/limits";
import type { PickRow } from "../data/races";
import { PickSelect, type PickOption } from "./pick-select";
import { useKeptForm } from "./use-kept-form";

const BOXES = [
  ["win", "Win", "Finishes first", "win_entry"], ["place", "Place", "First or second", "place_entry"], ["show", "Show", "Top three", "show_entry"],
  ["ex1", "Exacta: first", undefined, "exacta_first"], ["ex2", "Exacta: second", undefined, "exacta_second"],
] as const;

// The site-wide Spanish list reads these two as a location and a button, so the racing meaning is set here.
const ES_LABEL: Record<string, string> = { place: "Primero o segundo", show: "Entre los tres" };

/** My pick for one race. Saving again changes it. `times` is what the best pick of the day counts for, null when that's off; `best` is null when it didn't load. */
export function PickForm({ cardId, options, mine, best, times }: { cardId: string; options: PickOption[]; mine: PickRow | null; best: boolean | null; times: number | null }) {
  const { result, pending, formProps } = useKeptForm(savePick);
  const [find, setFind] = useState("");
  const [chosen, setChosen] = useState<Record<string, string>>(() => Object.fromEntries(BOXES.map(([name, , , key]) => [name, mine?.[key] ?? ""])));
  const id = useId();
  const es = useLang() === "es";
  const wanted = find.trim().toLowerCase();
  const box = ([name, label, hint, key]: (typeof BOXES)[number]) => (
    // Keyed on the saved value, so the box follows what was saved or taken back.
    <PickSelect key={`${name}:${mine?.[key] ?? ""}`} id={`${id}-${name}`} name={name} label={(es && ES_LABEL[name]) || label} hint={hint} value={mine?.[key] ?? ""}
      options={options.filter((o) => !wanted || o.label.toLowerCase().includes(wanted) || o.id === chosen[name] || o.id === mine?.[key])}
      onPick={(horse) => setChosen((c) => ({ ...c, [name]: horse }))} />
  );
  return (
    <form {...formProps} className="grid gap-4">
      <input type="hidden" name="card" value={cardId} />
      {options.length > FIELD_SHOWN && (
        <Field label="Find a horse or rider" htmlFor={`${id}-find`}>
          <TextInput id={`${id}-find`} type="search" value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} autoComplete="off" />
        </Field>
      )}
      <div className="grid gap-4 md:grid-cols-3">{BOXES.slice(0, PODIUM).map(box)}</div>
      <div className="grid gap-4 md:grid-cols-2">{BOXES.slice(PODIUM).map(box)}</div>
      <Field label="Why (optional)" htmlFor={`${id}-note`} hint={`A short note others can read. ${NOTE_MAX} letters.`}>
        <TextInput key={mine?.note ?? ""} id={`${id}-note`} name="note" maxLength={NOTE_MAX} defaultValue={mine?.note ?? ""} aria-describedby={`${id}-note-hint`} autoComplete="off" />
      </Field>
      {times !== null && best === null && <p className="hint">Your best pick of the day didn&rsquo;t load. Saving here leaves it as it is.</p>}
      {times !== null && best !== null && (
        <div>
          <input type="hidden" name="best_shown" value="1" />
          <label className="flex min-h-12 items-center gap-3 font-semibold">
            <input key={String(best)} type="checkbox" name="best" value="1" defaultChecked={best} className="h-6 w-6 shrink-0 accent-teal" aria-describedby={`${id}-best-hint`} />
            Best pick of the day
          </label>
          <p className="hint" id={`${id}-best-hint`}>Your winner counts {times} {times === 1 ? "time" : "times"}. One a day.</p>
        </div>
      )}
      <div><Button type="submit" variant="primary" icon="check" disabled={pending}>{pending ? "Saving..." : mine ? "Update my pick" : "Save my pick"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}
