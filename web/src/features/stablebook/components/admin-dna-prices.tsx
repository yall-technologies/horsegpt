import { ReasonForm } from "@features/admin-support";
import { Badge } from "@core/ui";
import { adminDnaPrice } from "../actions/admin-dna-price";
import { FIELD } from "../config/limits";
import { dollars, type DnaPrice } from "../domain/dna-order";

const plain = (cents: number) => dollars(cents).replace(/[$,]/g, "");

function Fields({ id, price }: { id: string; price?: DnaPrice }) {
  return <>
    <div className="field"><label htmlFor={`${id}-label`}>Lab name</label><input id={`${id}-label`} name="label" required maxLength={FIELD.name} defaultValue={price?.lab_label} className="input min-h-12" /></div>
    <div className="field"><label htmlFor={`${id}-price`}>Price in dollars</label><input id={`${id}-price`} name="price" required inputMode="decimal" maxLength={FIELD.price} defaultValue={price && plain(price.price_cents)} className="input min-h-12" /></div>
  </>;
}

/** The labs members can pick from, what each costs, and whether it is offered. */
export function AdminDnaPrices({ prices }: { prices: DnaPrice[] }) {
  return (
    <div className="grid gap-3">
      <ul className="grid gap-3" data-testid="dna-prices">
        {prices.map((p) => (
          <li key={p.lab_key} className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
            <p className="flex flex-wrap items-center gap-2"><span className="font-semibold long-text">{p.lab_label}</span><span>{dollars(p.price_cents)}</span><Badge tone={p.status === "active" ? "ok" : "neutral"}>{p.status === "active" ? "Offered" : "Off"}</Badge></p>
            <details><summary className="flex min-h-12 cursor-pointer items-center font-semibold underline">Change it</summary>
              <ReasonForm key={`${p.lab_label}-${p.price_cents}-${p.status}`} action={adminDnaPrice} hidden={{ lab: p.lab_key }} buttons={[{ value: "on", label: "Save and offer it", variant: "primary" }, { value: "off", label: "Save and turn it off" }]}>
                <Fields id={p.lab_key} price={p} />
              </ReasonForm></details>
          </li>
        ))}
      </ul>
      <h3>Add a lab</h3>
      <ReasonForm key={prices.length} action={adminDnaPrice} hidden={{}} buttons={[{ value: "on", label: "Add the lab", variant: "primary" }]}><Fields id="new-lab" /></ReasonForm>
    </div>
  );
}
