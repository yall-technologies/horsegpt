import type { ReactNode } from "react";
import { longDate } from "@/lib/care-dates";
import { barnView } from "../data/barn";
import { optionsFor } from "../data/options";
import { barnRows } from "../data/rows";
import { ROUND_REPEATS } from "../domain/forms/work";
import { labelOf } from "../domain/lists";
import { dots } from "../domain/say";
import { FormButton } from "./form-button";

type More = { id: string; name: string; kind_key: string | null; place_id: string | null; repeat_every: string; repeat_days: number | null; starts_on: string | null; in_order: boolean };

/** What each checklist shows below its name: its kind, its place, how it comes back, and the button to change that. */
export async function roundSlots(): Promise<{ slots: Record<string, ReactNode>; kinds: { value: string; label: string; lists: string[] }[] }> {
  const { barn, can } = await barnView(Promise.resolve({}));
  if (!barn) return { slots: {}, kinds: [] };
  const [lists, options] = await Promise.all([barnRows<More>("checklists", "id,name,kind_key,place_id,repeat_every,repeat_days,starts_on,in_order", barn.barn_id), optionsFor(barn.barn_id, ["checklistKinds", "places"])]);
  const slots = Object.fromEntries(lists.rows.map((l) => {
    const said = dots(labelOf(options.checklistKinds, l.kind_key), options.places.find((p) => p.value === l.place_id)?.label, l.repeat_every !== "daily" && l.starts_on && (l.repeat_every === "days" ? `every ${l.repeat_days} days` : labelOf(ROUND_REPEATS, l.repeat_every).toLowerCase()), l.repeat_every !== "daily" && l.starts_on && `from ${longDate(l.starts_on)}`, l.in_order && "in order");
    return [l.id, (
      <div key={l.id} className="flex flex-wrap items-center gap-2">
        {said && <p className="long-text min-w-0 flex-1 text-[15px]">{said}</p>}
        {can.edit && <FormButton form="checklistMore" barn={barn.barn_id} options={options} values={l} label="When and where" variant="ghost" aria={`When and where: ${l.name}`} />}
      </div>
    )];
  }));
  const kinds = options.checklistKinds.map((k) => ({ ...k, lists: lists.rows.filter((l) => l.kind_key === k.value).map((l) => l.id) })).filter((k) => k.lists.length);
  return { slots, kinds };
}
