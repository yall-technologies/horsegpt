"use client";
import { useId } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { TEXT } from "../config/limits";
import type { Animal, StockBarn } from "../domain/types";
import { ParentField } from "./parent-field";
import type { HerdOption } from "./target-fields";

type Choice = { id: string; label: string };
/** The less often used details of an animal, folded under one heading. */
export function AnimalMore({ animal, barns, herds, parents, brands }: { animal?: Animal; barns: StockBarn[]; herds: HerdOption[]; parents: Choice[]; brands: Choice[] }) {
  const id = useId();
  const others = parents.filter((p) => p.id !== animal?.id);
  // What the animal already has stays picked even when it isn't on the list, so saving never wipes it.
  const barnList = barns.filter((b) => b.edit || b.id === animal?.barn_id);
  const lostBarn = animal?.barn_id && !barnList.some((b) => b.id === animal.barn_id) ? animal.barn_id : null;
  const lostBrand = animal?.brand_id && !brands.some((b) => b.id === animal.brand_id) ? animal.brand_id : null;
  const text = (name: "name" | "official_id" | "breed" | "bought_from", label: string, max: number) => (
    <Field label={label} htmlFor={`${id}-${name}`}><TextInput id={`${id}-${name}`} name={name} maxLength={max} defaultValue={animal?.[name] ?? ""} autoComplete="off" /></Field>
  );
  return (
    <details className="rounded-[12px] border border-line bg-card px-3">
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">More about this animal</summary>
      <div className="grid gap-4 pb-4 pt-2 md:grid-cols-2">
        {text("name", "Name", TEXT.name)}
        {text("official_id", "Official ID", TEXT.word)}
        {text("breed", "Breed", TEXT.word)}
        {brands.length > 0 || lostBrand ? (
          <Field label="Brand" htmlFor={`${id}-brand`}>
            <Select id={`${id}-brand`} name="brand" defaultValue={animal?.brand_id ?? ""}>
              <option value="">No brand</option>
              {lostBrand && <option value={lostBrand}>The brand it has now</option>}
              {brands.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
            </Select>
          </Field>
        ) : null}
        <ParentField label="Mother" name="dam" parents={others} picked={animal?.dam_id} typed={animal?.dam_name} />
        <ParentField label="Father" name="sire" parents={others} picked={animal?.sire_id} typed={animal?.sire_name} />
        <Field label="Bought on" htmlFor={`${id}-on`}><TextInput id={`${id}-on`} name="bought_on" type="date" defaultValue={animal?.bought_on ?? ""} /></Field>
        {text("bought_from", "Bought from", TEXT.line)}
        {(barnList.length > 0 || lostBarn) && (
          <Field label="Barn" htmlFor={`${id}-barn`}>
            <Select id={`${id}-barn`} name="barn" defaultValue={animal?.barn_id ?? ""}>
              <option value="">Not kept at a barn</option>
              {lostBarn && <option value={lostBarn}>The barn it is at now</option>}
              {barnList.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
        )}
        {!animal && herds.length > 0 && (
          <Field label="Herd" htmlFor={`${id}-herd`}>
            <Select id={`${id}-herd`} name="herd" defaultValue="">
              <option value="">No herd</option>
              {herds.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </Select>
          </Field>
        )}
      </div>
    </details>
  );
}
