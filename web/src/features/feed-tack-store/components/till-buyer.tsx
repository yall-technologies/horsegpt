"use client";
import { Field, Select } from "@/components/care/fields";
import { usd } from "@/lib/market/core";
import { pastLimit, type TillSetup } from "../domain/till";

export type Picked = { account: string; charge: boolean; place: string; reason: string };
/** Who is buying, where the goods come from, and why there is no tax. Only for stores that set up CounterTop. */
export function TillBuyer({ setup, picked, total, pick }: { setup: TillSetup; picked: Picked; total: number; pick: (p: Partial<Picked>) => void }) {
  const account = setup.accounts.find((a) => a.id === picked.account);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {setup.accounts.length > 0 && (
        <Field label="Who is buying" htmlFor="till-account">
          <Select id="till-account" value={picked.account} onChange={(e) => pick({ account: e.target.value, charge: e.target.value !== "", reason: "" })}>
            <option value="">Someone without an account</option>{setup.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </Field>
      )}
      {account ? (
        <div className="grid content-center text-[15px]">
          <p><span>Owes now:</span> <span className="font-semibold num">{usd(account.owed)}</span></p>
          {account.exempt && <p><span>No sales tax:</span> {account.exempt}</p>}
          {picked.charge && pastLimit(account, total) && <p role="alert" className="font-semibold text-error"><span>This goes past their limit of</span> {usd(account.limit ?? 0)}. <span>You can still finish it. The charge is marked.</span></p>}
        </div>
      ) : (
        <Field label="Sales tax" htmlFor="till-reason">
          <Select id="till-reason" value={picked.reason} onChange={(e) => pick({ reason: e.target.value })}>
            <option value="">Charge tax</option>{setup.reasons.map((r) => <option key={r} value={r}>{`No tax: ${r}`}</option>)}
          </Select>
        </Field>
      )}
      {setup.places.length > 0 && (
        <Field label="Taken from" htmlFor="till-place">
          <Select id="till-place" value={picked.place} onChange={(e) => pick({ place: e.target.value })}><option value="">Main store</option>{setup.places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        </Field>
      )}
    </div>
  );
}
