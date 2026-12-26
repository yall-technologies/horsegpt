"use client";
import { useId, useState } from "react";
import { Field, Select } from "@/components/care/fields";
import { StockPicker, type PickAnimal } from "./stock-picker";

export type HerdOption = { id: string; name: string; head: number };
/** Who a form is for: animals already chosen, a herd already chosen, or a choice made on the form. */
export type Target = { ids: string[] } | { herd: string } | { rows: PickAnimal[]; herds: HerdOption[] };

export function TargetFields({ target }: { target: Target }) {
  const id = useId();
  const [herd, setHerd] = useState("");
  if ("ids" in target) return <input type="hidden" name="ids" value={target.ids.join(",")} />;
  if ("herd" in target) return <input type="hidden" name="herd" value={target.herd} />;
  return (
    <div className="grid gap-3">
      {target.herds.length > 0 && (
        <Field label="Who" htmlFor={id}>
          <Select id={id} name="herd" value={herd} onChange={(e) => setHerd(e.target.value)}>
            <option value="">Pick animals by tag</option>
            {target.herds.map((h) => <option key={h.id} value={h.id}>{`Everyone in ${h.name} (${h.head})`}</option>)}
          </Select>
        </Field>
      )}
      {!herd && <StockPicker rows={target.rows} />}
    </div>
  );
}
