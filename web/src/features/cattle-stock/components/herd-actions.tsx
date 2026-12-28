import { Field, TextInput } from "@/components/care/fields";
import { moveHerdAction } from "../actions/move-herd";
import { putInHerdAction } from "../actions/put-in-herd";
import { TEXT } from "../config/limits";
import type { CareList } from "../domain/types";
import { CareForm } from "./care-form";
import { CheckForm } from "./check-form";
import { CostForm } from "./cost-form";
import { HerdSection } from "./herd-section";
import { StockForm } from "./stock-form";
import { StockPicker, type PickAnimal } from "./stock-picker";
import { UseForm } from "./use-form";

type Props = {
  herd: string; today: string; offline: boolean; here: PickAnimal[]; others: PickAnimal[]; edit: boolean; money: boolean;
  events: { id: string; name: string; starts_on: string }[]; careKinds: string[]; saved: CareList[]; costKinds: string[];
};

/** Everything that can be done to the whole herd at once. A herd kept as a count can only be moved, or have animals put in. */
export function HerdActions({ herd, today, offline, here, others, edit, money, events, careKinds, saved, costKinds }: Props) {
  const target = { herd };
  return (
    <section aria-labelledby="do-h" className="grid gap-2">
      <h2 id="do-h" className="text-[17px]">What you can do</h2>
      {here.length > 0 && (
        <>
          <HerdSection title="Log use for everyone"><UseForm target={target} today={today} events={events} offline={offline} /></HerdSection>
          <HerdSection title="Log care for everyone"><CareForm target={target} today={today} kinds={careKinds} saved={saved} offline={offline} /></HerdSection>
          {money && <HerdSection title="Add a cost for everyone"><CostForm target={target} today={today} kinds={costKinds} /></HerdSection>}
        </>
      )}
      <HerdSection title="Move them">
        <StockForm action={moveHerdAction} submit="Move them" variant="secondary" hidden={{ herd }}>
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Where they went" htmlFor="move-place"><TextInput id="move-place" name="place" required maxLength={TEXT.place} autoComplete="off" /></Field>
            <Field label="Day" htmlFor="move-day"><TextInput id="move-day" name="day" type="date" required defaultValue={today} max={today} /></Field>
          </div>
        </StockForm>
      </HerdSection>
      {here.length > 0 && <HerdSection title="Check them"><CheckForm herd={herd} today={today} rows={here} offline={offline} /></HerdSection>}
      {edit && (
        <HerdSection title="Put animals in" open={here.length === 0}>
          {others.length === 0 ? <p className="text-muted">There are no other animals to put in.</p> : (
            <StockForm action={putInHerdAction} submit="Put them in" icon="plus" variant="secondary" hidden={{ herd, way: "in" }}>
              <StockPicker key={others.length} rows={others} />
            </StockForm>
          )}
        </HerdSection>
      )}
    </section>
  );
}
