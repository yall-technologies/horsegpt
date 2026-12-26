import Link from "next/link";
import { Field, Select, TextInput } from "@/components/care/fields";
import type { Choice, PlanInitial } from "./plan-initial";

const CENTS = 100;
const PLACE_MAX = 200;

/** The optional part of the trip form: where it starts, the truck, miles and fuel. */
export function PlanRouteFields({ initial, trucks }: { initial: PlanInitial; trucks: Choice[] }) {
  return (
    <details className="rounded-[16px] border border-line bg-card px-4 py-1">
      <summary className="min-h-11 cursor-pointer content-center font-semibold">Route, truck and fuel (optional)</summary>
      <div className="grid gap-4 py-3">
        <Field label="Starting point (town or ZIP)" htmlFor="fromPlace"><TextInput id="fromPlace" name="fromPlace" maxLength={PLACE_MAX} defaultValue={initial.fromPlace ?? ""} /></Field>
        <Field label="Truck" htmlFor="truck">
          <Select id="truck" name="truck" defaultValue={initial.truckId ?? ""}>
            <option value="">No truck picked</option>
            {trucks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </Field>
        {trucks.length === 0 && <p className="text-[15px] text-muted">No trucks saved yet. <Link href="/travel/rigs">Add one under Trucks and trailers</Link></p>}
        <Field label="Miles one way, if you know them" htmlFor="miles"><TextInput id="miles" name="miles" inputMode="numeric" defaultValue={initial.miles ?? ""} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Miles per gallon with the trailer" htmlFor="mpg"><TextInput id="mpg" name="mpg" inputMode="decimal" defaultValue={initial.fuelMpg ?? ""} /></Field>
          <Field label="Fuel price a gallon" htmlFor="fuel"><TextInput id="fuel" name="fuel" inputMode="decimal" defaultValue={initial.fuelPriceCents ? (initial.fuelPriceCents / CENTS).toFixed(2) : ""} /></Field>
        </div>
      </div>
    </details>
  );
}
