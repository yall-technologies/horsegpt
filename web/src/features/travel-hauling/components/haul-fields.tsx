"use client";
import { useState } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { US_STATES } from "@/lib/travel/states";
import { PRICE_KINDS, TRAILER_TYPES, pairs } from "../domain/words";
import { HaulKindPicker, type HaulKind } from "./haul-kind-picker";
import { HAUL_MAX } from "./haul-limits";

export type HaulValues = {
  kind: HaulKind; fromCity: string | null; fromState: string; toCity: string | null; toState: string; leaveOn: string;
  spaces: number | null; notes: string | null; priceCents: number | null; priceKind: string | null; trailerType: string | null;
};
const STATES = US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>);

/** Two side by side where there is room for a whole date, one under the other where there isn't. */
const PAIRS = "grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,max(13rem,40%)),1fr))] [&>.field]:content-start";

/** Every field of a hauling post. `prefix` keeps ids apart when more than one is on the page. */
export function HaulFields({ today, initial, prefix = "" }: { today: string; initial?: HaulValues; prefix?: string }) {
  const [kind, setKind] = useState<HaulKind>(initial?.kind ?? "have_room");
  const id = (k: string) => `${prefix}${k}`;
  const town = (name: "fromCity" | "toCity", label: string) => (
    <Field label={label} htmlFor={id(name)}><TextInput id={id(name)} name={name} maxLength={HAUL_MAX.town} defaultValue={initial?.[name] ?? ""} /></Field>
  );
  const state = (name: "fromState" | "toState", label: string) => (
    <Field label={label} htmlFor={id(name)}>
      <Select id={id(name)} name={name} required defaultValue={initial?.[name] ?? ""}><option value="">Pick a state</option>{STATES}</Select>
    </Field>
  );
  return (
    <>
      <HaulKindPicker kind={kind} onPick={setKind} />
      <div className={PAIRS}>
        {town("fromCity", "From town (optional)")}
        {state("fromState", "From state")}
        {town("toCity", "To town (optional)")}
        {state("toState", "To state")}
        <Field label="Leaving on" htmlFor={id("date")}><TextInput id={id("date")} name="date" type="date" required min={today} defaultValue={initial?.leaveOn} /></Field>
        <Field label={kind === "have_room" ? "Spaces open (optional)" : "Horses to haul (optional)"} htmlFor={id("spaces")}>
          <TextInput id={id("spaces")} name="spaces" type="number" inputMode="numeric" min={1} max={HAUL_MAX.horses} defaultValue={initial?.spaces ?? ""} />
        </Field>
      </div>
      <details className="grid gap-2" open={initial?.priceCents != null || Boolean(initial?.trailerType)}>
        <summary className="min-h-11 cursor-pointer content-center font-semibold text-teal">Price and trailer (optional)</summary>
        <div className={`${PAIRS} pt-2`}>
          <Field label="Your price (optional)" htmlFor={id("price")} hint="In dollars">
            <TextInput id={id("price")} name="price" inputMode="decimal" aria-describedby={id("price-hint")} defaultValue={initial?.priceCents != null ? initial.priceCents / 100 : ""} />
          </Field>
          <Field label="Price is" htmlFor={id("priceKind")}>
            <Select id={id("priceKind")} name="priceKind" defaultValue={initial?.priceKind ?? ""}>
              <option value="">Not sure yet</option>{pairs(PRICE_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Select>
          </Field>
          <Field label="Trailer (optional)" htmlFor={id("trailer")}>
            <Select id={id("trailer")} name="trailer" defaultValue={initial?.trailerType ?? ""}>
              <option value="">Not said</option>{pairs(TRAILER_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Select>
          </Field>
        </div>
      </details>
      <Field label="Notes (optional)" htmlFor={id("haul-notes")} hint="Trailer type, stops on the way, what's included. Don't post your phone number: members message you here.">
        <TextArea id={id("haul-notes")} name="notes" maxLength={HAUL_MAX.notes} aria-describedby={id("haul-notes-hint")} defaultValue={initial?.notes ?? ""} />
      </Field>
    </>
  );
}
