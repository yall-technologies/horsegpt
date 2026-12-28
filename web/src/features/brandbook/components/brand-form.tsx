"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { StockForm, WordSelect } from "@features/cattle-stock";
import { saveBrandAction } from "../actions/save-brand";
import { FIELD } from "../config/limits";
import type { Brand, Choice } from "../domain/types";
import { BrandPad } from "./brand-pad";
import { StateField } from "./state-field";

/** Add a brand, or change one: what it is first, then its registration. */
export function BrandForm({ brand, species, places, barns, horses, notice }: { brand?: Brand; species: string[]; places: string[]; barns: Choice[]; horses: Choice[]; notice: number }) {
  const id = useId();
  const line = (name: "brand_label" | "reads_as" | "reg_number" | "registered_to", label: string, max: number, hint?: string) => (
    <Field label={label} htmlFor={`${id}-${name}`} hint={hint}><TextInput id={`${id}-${name}`} name={name} required={name === "brand_label"} maxLength={max} defaultValue={brand?.[name] ?? ""} autoComplete="off" aria-describedby={hint ? `${id}-${name}-hint` : undefined} /></Field>
  );
  const lost = (list: Choice[], value: string | null | undefined, words: string) => value && !list.some((x) => x.id === value) ? <option value={value}>{words}</option> : null;
  return (
    <StockForm action={saveBrandAction} submit={brand ? "Save changes" : "Add brand"} icon={brand ? "check" : "plus"} hidden={brand ? { id: brand.id } : undefined}>
      <div key={brand ? JSON.stringify(brand) : "new"} className="grid gap-5">
        <div className="grid gap-5 lg:grid-cols-[auto_1fr]">
          <BrandPad name="drawing" start={brand?.drawing ?? null} />
          <div className="grid content-start gap-3 md:grid-cols-2">
            {line("brand_label", "Brand", FIELD.label)}
            {line("reads_as", "How it reads", FIELD.reads, "Left to right, top to bottom, like Rocking R Bar.")}
            <WordSelect label="Where it sits" name="sits_on" words={places} value={brand?.sits_on} empty="Not set" />
            <WordSelect label="Used on" name="species" words={species} value={brand?.species} empty="Not set" />
            {horses.length > 0 && (
              <Field label="Only on one horse (optional)" htmlFor={`${id}-horse`}>
                <Select id={`${id}-horse`} name="horse" defaultValue={brand?.animal_id ?? ""}><option value="">No, all of ours</option>{lost(horses, brand?.animal_id, "The horse set now")}<HorseOptions horses={horses.map((h) => ({ id: h.id, name: h.label }))} /></Select>
              </Field>
            )}
            {barns.length > 0 && (
              <Field label="Barn" htmlFor={`${id}-barn`}>
                <Select id={`${id}-barn`} name="barn" defaultValue={brand?.barn_id ?? ""}><option value="">No barn</option>{lost(barns, brand?.barn_id, "The barn set now")}{barns.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}</Select>
              </Field>
            )}
          </div>
        </div>
        <fieldset className="grid gap-3 md:grid-cols-2">
          <legend className="mb-2 font-semibold">Registration</legend>
          <StateField label="State it is registered in" value={brand?.state} />
          {line("reg_number", "Registration number", FIELD.word)}
          {line("registered_to", "Registered to", FIELD.line)}
          <Field label="Renew by" htmlFor={`${id}-renews`} hint={`Goes on your calendar ${notice} days ahead.`}><TextInput id={`${id}-renews`} name="renews_on" type="date" defaultValue={brand?.renews_on ?? ""} aria-describedby={`${id}-renews-hint`} /></Field>
        </fieldset>
        <Field label="Notes" htmlFor={`${id}-notes`}><TextArea id={`${id}-notes`} name="notes" maxLength={FIELD.note} defaultValue={brand?.notes ?? ""} /></Field>
      </div>
    </StockForm>
  );
}
