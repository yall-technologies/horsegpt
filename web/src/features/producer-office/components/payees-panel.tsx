import { Field, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { money } from "@/lib/producer-core";
import type { Klass } from "@/lib/data/producer";
import { namePayoutAction } from "../actions/payees-name";
import { savePayeesAction } from "../actions/payees-save";
import { classPayees, unnamedPayouts } from "../data/payout-reads";
import { riderRest } from "../domain/payout-money";
import { PAYEE_ROLES, payeeWords } from "../domain/round-kinds";
import { summaryClass } from "./section";

/** Who besides the rider is paid, and names still missing after the money is worked out. */
export async function PayeesPanel({ eventId, k }: { eventId: string; k: Klass }) {
  const [payees, open] = await Promise.all([classPayees(k.id), unnamedPayouts(k.id)]);
  const pct = new Map(payees.rows.map((x) => [x.payee_role, Number(x.pct)]));
  return (
    <details className="rounded-[12px] border border-line px-3 py-1">
      <summary className={summaryClass}>Who else gets paid<span className="sr-only">: {k.name}</span></summary>
      <div className="grid gap-3 py-2">
        {payees.failed ? <p role="alert">This can&apos;t be read right now. Try again in a minute.</p> : (
          <>
            <p className="text-[15px]"><span>Percent of each place. The rider gets the rest: </span><strong className="num">{riderRest([...pct.values()])}%</strong></p>
            <OfficeForm action={savePayeesAction} hidden={{ event: eventId, class: k.id }} submit={<>Save shares<span className="sr-only">: {k.name}</span></>} variant="secondary" reset={false} label={`Who else gets paid: ${k.name}`}>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                {PAYEE_ROLES.map(([role, words]) => (
                  <Field key={role} label={`${words} (%)`} htmlFor={`${role}-${k.id}`}>
                    <TextInput id={`${role}-${k.id}`} name={role} inputMode="decimal" placeholder="0" defaultValue={pct.get(role) ?? ""} />
                  </Field>
                ))}
              </div>
            </OfficeForm>
          </>
        )}
        {open.failed && <p role="alert">The list of missing names can&apos;t be read right now.</p>}
        {open.rows.length > 0 && (
          <div className="grid gap-2">
            <h4 className="font-semibold">Money that needs a name</h4>
            <ul className="grid gap-2">
              {open.rows.map((x) => (
                <li key={x.id} className="grid gap-2 rounded-[12px] bg-side p-3">
                  <p><strong>{payeeWords(x.payee_role)}</strong> · <span className="num">{money(x.amount_cents)}</span> · {x.results.rider_name} · {x.results.horse_name}</p>
                  <OfficeForm action={namePayoutAction} hidden={{ event: eventId, payout: x.id }} submit={<>Save name<span className="sr-only"> for {x.results.horse_name}</span></>} variant="secondary" size="sm" inline label={`Name for ${x.results.horse_name}`}>
                    <Field label="Who gets it" htmlFor={`who-${x.id}`}><TextInput id={`who-${x.id}`} name="name" required maxLength={120} /></Field>
                  </OfficeForm>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </details>
  );
}
