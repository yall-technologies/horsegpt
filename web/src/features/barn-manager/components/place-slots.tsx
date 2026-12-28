import type { ReactNode } from "react";
import { ButtonLink } from "@core/ui";
import { barnView } from "../data/barn";
import { optionsFor } from "../data/options";
import { areas } from "../data/places";
import { labelOf } from "../domain/lists";
import { amount, dots } from "../domain/say";
import { FormButton } from "./form-button";

/** What each place on the map page shows more of, and the button that adds any kind of area. */
export async function placeSlots(): Promise<{ slots: Record<string, ReactNode>; add: ReactNode }> {
  const { barn, can } = await barnView(Promise.resolve({}));
  if (!barn || !can.team) return { slots: {}, add: null };
  const [list, options] = await Promise.all([areas(barn.barn_id), optionsFor(barn.barn_id, ["areaKinds", "sites"])]);
  return {
    add: can.edit && <FormButton form="area" barn={barn.barn_id} options={options} label="Add another kind of area" size="md" icon="plus" className="max-md:w-full" />,
    slots: Object.fromEntries(list.map((a) => [a.id, (
      <div key={a.id} className="grid gap-2">
        <p className="long-text text-[15px] text-muted">{dots(a.kind_key && a.kind_key !== a.kind && labelOf(options.areaKinds, a.kind_key), a.also_key && `also ${labelOf(options.areaKinds, a.also_key).toLowerCase()}`, options.sites.find((s) => s.value === a.site_id)?.label, a.acres !== null && `${amount(Number(a.acres))} acres`)}</p>
        <div><ButtonLink href={`/barn/places/${a.id}`} size="sm">Open {a.name}</ButtonLink></div>
      </div>
    )])),
  };
}
