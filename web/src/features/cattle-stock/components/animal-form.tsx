"use client";
import { useId } from "react";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { saveAnimalAction } from "../actions/save-animal";
import { TEXT, WIDE } from "../config/limits";
import type { StockLists } from "../data/rules";
import type { Animal, StockBarn } from "../domain/types";
import { kindOf, sexOf, usedFor } from "../domain/words";
import { AnimalMore } from "./animal-more";
import { StockForm } from "./stock-form";
import type { HerdOption } from "./target-fields";
import { WordSelect } from "./word-select";

const WEIGHT_CHARS = 5;
const MONTH_CHARS = 7;
type Choice = { id: string; label: string };

/** Add or edit one animal: the essentials first, everything else folded away. */
export function AnimalForm({ animal, lists, barns, herds, parents, brands, maxRuns, own }: {
  animal?: Animal; lists: StockLists; barns: StockBarn[]; herds: HerdOption[]; parents: Choice[]; brands: Choice[]; maxRuns: number; own?: boolean;
}) {
  const id = useId();
  // A new key after a save puts the saved values back in the boxes.
  const saved = animal ? JSON.stringify(animal) : "new";
  return (
    <StockForm action={saveAnimalAction} submit={animal ? "Save changes" : "Add animal"} icon="check" hidden={animal ? { id: animal.id } : undefined}>
      <div key={saved} className="grid gap-4">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Field label="Tag or ear tag" htmlFor={`${id}-tag`}><TextInput id={`${id}-tag`} name="tag" required maxLength={TEXT.tag} defaultValue={animal?.tag} autoComplete="off" /></Field>
          <WordSelect label="Kind" name="kind" words={lists.kind} value={animal ? kindOf(animal) : undefined} required />
          <WordSelect label="Used for" name="use" words={lists.use} value={animal ? usedFor(animal) : undefined} empty="Not set" />
          <WordSelect label="Sex" name="sex" words={lists.sex} value={animal ? sexOf(animal) : undefined} empty="Not set" />
          <Field label="Born (month)" htmlFor={`${id}-born`} hint="Close is fine. Shows its age.">
            <TextInput id={`${id}-born`} name="born" type="month" defaultValue={animal?.born_on?.slice(0, MONTH_CHARS) ?? ""} aria-describedby={`${id}-born-hint`} />
          </Field>
          <Field label="Color" htmlFor={`${id}-color`}><TextInput id={`${id}-color`} name="color" maxLength={TEXT.word} defaultValue={animal?.color ?? ""} autoComplete="off" /></Field>
          <Field label="Weight (lb)" htmlFor={`${id}-w`}><TextInput id={`${id}-w`} name="weight" inputMode="numeric" maxLength={WEIGHT_CHARS} defaultValue={animal?.weight_lb ?? ""} /></Field>
          <Field label="Most runs a day" htmlFor={`${id}-max`} hint="You get a rest warning past this.">
            <TextInput id={`${id}-max`} name="max_runs" type="number" min={1} max={WIDE.runsADay} defaultValue={animal?.max_runs_per_day ?? maxRuns} aria-describedby={`${id}-max-hint`} />
          </Field>
        </div>
        {(!animal || own) && <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="hidden" name="for_sale_asked" value="1" /><input type="checkbox" name="for_sale" defaultChecked={animal?.for_sale} className="h-6 w-6 accent-teal" />For sale</label>}
        <AnimalMore animal={animal} barns={barns} herds={herds} parents={parents} brands={brands} />
        <Field label="Notes" htmlFor={`${id}-notes`}><TextArea id={`${id}-notes`} name="notes" maxLength={TEXT.notes} defaultValue={animal?.notes ?? ""} /></Field>
      </div>
    </StockForm>
  );
}
