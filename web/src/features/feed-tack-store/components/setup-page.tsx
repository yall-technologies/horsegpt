import "server-only";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { WEEK } from "@core/forms/days";
import { box, choices, dollarBox, dollars, facts } from "@core/forms/show";
import { liveNumbers, liveText } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { EmptyState } from "@core/ui";
import { AppSwitch } from "@core/ui/app-switch";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { dropZone } from "../actions/drop-zone";
import { saveSetup } from "../actions/save-setup";
import { saveZone } from "../actions/save-zone";
import { FIELD, STATEMENT_DAY_MAX, TAX_MAX, TERMS_MAX } from "../config/limits";
import { myStore, zones, type Store } from "../data/store";
import { rateWords } from "../domain/tax";
import type { Zone } from "../domain/types";
import { CARD, CounterFrame, NotLoaded, Part } from "./counter-frame";

async function Rules({ shop, setup }: Store) {
  const [{ store_terms_days: usual }, note, timer] = await Promise.all([liveNumbers(["store_terms_days"]), liveText("store_tax_note"), readLiveFlag("store_timer")]);
  return (
    <div className={CARD}>
      <ActionForm action={saveSetup} submit={setup ? "Save" : "Open my counter"} hidden={{ shop: shop.id }} className="gap-4">
        <Field label="Sales tax, in percent" htmlFor="tax" hint={note}><TextInput id="tax" name="tax" inputMode="decimal" placeholder="7.25" aria-describedby="tax-hint" defaultValue={setup ? rateWords(setup.tax_percent) : ""} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Days to pay a statement" htmlFor="terms" hint={`0 to ${TERMS_MAX}. Blank uses ${usual}.`}><TextInput id="terms" name="terms" inputMode="numeric" defaultValue={box(setup?.terms_days)} /></Field>
          <Field label="Day of the month you send statements" htmlFor="statement_day" hint={timer ? `1 to ${STATEMENT_DAY_MAX}. We remind you that day, and one tap sends them all.` : `1 to ${STATEMENT_DAY_MAX}. Reminders aren't switched on yet. Send statements from House accounts.`}><TextInput id="statement_day" name="statement_day" inputMode="numeric" defaultValue={box(setup?.statement_day)} /></Field>
        </div>
        <Field label="Words at the bottom of a receipt" htmlFor="note" hint="Like your return rules or your hours."><TextArea id="note" name="note" maxLength={FIELD.address} defaultValue={box(setup?.receipt_note)} /></Field>
      </ActionForm>
      <p className="text-[15px] text-muted">{`The most a tax rate can be here is ${TAX_MAX} percent.`}</p>
    </div>
  );
}
function ZoneForm({ shop, z, names }: { shop: string; z?: Zone; names: string[] }) {
  const at = z?.id ?? "new";
  return (
    <ActionForm action={saveZone} submit="Save area" hidden={{ shop, ...(z ? { zone: z.id } : {}) }} className="gap-4">
      <Field label="Area" htmlFor={`name-${at}`}><TextInput id={`name-${at}`} name="name" required maxLength={FIELD.name} list={`names-${at}`} autoComplete="off" defaultValue={z?.name} /></Field>
      <datalist id={`names-${at}`}>{names.map((n) => <option key={n} value={n} />)}</datalist>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Delivery fee in dollars" htmlFor={`fee-${at}`}><TextInput id={`fee-${at}`} name="fee" inputMode="decimal" defaultValue={dollarBox(z?.fee_cents)} /></Field>
        <Field label="Smallest order in dollars" htmlFor={`min-${at}`}><TextInput id={`min-${at}`} name="min" inputMode="decimal" defaultValue={dollarBox(z?.min_cents)} /></Field>
      </div>
      <fieldset className="grid gap-1"><legend className="font-semibold">Days you go there</legend>
        <p className="text-[15px] text-muted">None ticked means any day.</p>
        <div className="flex flex-wrap gap-x-5">{WEEK.map((d, i) => <label key={d} className="flex min-h-12 items-center gap-2"><input type="checkbox" name={`day_${i}`} value="1" defaultChecked={z?.days.includes(i)} className="h-5 w-5 accent-teal" />{d}</label>)}</div>
      </fieldset>
    </ActionForm>
  );
}
async function Zones({ shop }: { shop: string }) {
  const [r, names, on] = await Promise.all([zones(shop), liveText("store_zone_names"), readLiveFlag("store_deliveries")]);
  if (!on) return null;
  return (
    <Part id="areas" title="Delivery areas" sub="Buyers pick their area in the basket and see the fee and the days.">
      {r.failed ? <NotLoaded what="Your delivery areas" /> : (
        <>
          {!r.rows.length && <p className="text-muted">None yet. Without one, buyers can pick up or have it shipped.</p>}
          <ul aria-label="Delivery areas" className="grid gap-3">
            {r.rows.map((z) => (
              <li key={z.id} className={CARD}>
                <h3 className="text-[17px] long-text">{z.name}</h3>
                <p className="text-[15px]">{facts(z.fee_cents ? `${dollars(z.fee_cents)} to deliver` : "Free delivery", z.min_cents > 0 && `orders from ${dollars(z.min_cents)}`, z.days.length ? z.days.map((d) => WEEK[d]).join(", ") : "any day")}</p>
                <MoreBox title="Change this area"><ZoneForm shop={shop} z={z} names={choices(names)} /></MoreBox>
                <SureForm action={dropZone} hidden={{ shop, zone: z.id, name: z.name }} label="Remove" sure="Tap again to remove" />
              </li>
            ))}
          </ul>
          <MoreBox key={r.rows.length} title="Add an area"><ZoneForm shop={shop} names={choices(names)} /></MoreBox>
        </>
      )}
    </Part>
  );
}
async function Setup() {
  const { store, failed, userId } = await myStore();
  const words = !userId ? <EmptyState icon="farm" title="Sign in to open your store" action={{ label: "Sign in", href: "/signin" }} />
    : failed ? <NotLoaded what="Your store" />
    : !store ? <EmptyState icon="farm" title="Open a shop first" body="CounterTop runs the counter of a shop: the register, house accounts, stock and deliveries." action={{ label: "Open a shop", href: "/shop/manage" }} /> : null;
  if (words || !store) return <CounterFrame tab="setup" title="Setup">{words}</CounterFrame>;
  return (
    <CounterFrame tab="setup" title="Setup" sub={store.shop.name}>
      <Part id="rules" title="Tax and terms"><Rules {...store} /></Part>
      {store.setup && <Zones shop={store.shop.id} />}
    </CounterFrame>
  );
}
export const SetupPage = () => <AppSwitch on="app_countertop" name="CounterTop">{() => <Setup />}</AppSwitch>;
