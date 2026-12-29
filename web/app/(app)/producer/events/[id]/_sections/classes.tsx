import { classPurse, eventClasses, eventEntries, eventExtras, ruleChoices, type Klass } from "@/lib/data/producer";
import { PayeesPanel, PayoutPlan, ROUND_WORDS, RoundPanel, TemplatePicker } from "@features/producer-office/server";
import { CLASS_STATUS, EXTRA_KINDS, label, money, whenIn } from "@/lib/producer-core";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Field, Select, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { ClassFields } from "./class-fields";
import { RemoveButton } from "./remove";
import { addClassAction, classStatusAction, updateClassAction } from "../../../office-actions";
import { addExtraAction } from "../../../office-actions-event";

export async function ClassesSection({ eventId, tz }: { eventId: string; tz: string }) {
  const [classes, extras, entries, { registries }] = await Promise.all([eventClasses(eventId), eventExtras(eventId), eventEntries(eventId), ruleChoices()]);
  if (classes.state === "error") return <ErrorState title="Classes can't be read right now" body="Nothing is lost. Try again in a minute." />;
  const purses = new Map(await Promise.all(classes.rows.map(async (c) => [c.id, await classPurse(c.id)] as const)));
  const card = (c: Klass) => {
    const p = purses.get(c.id);
    const n = entries.rows.filter((x) => x.class_id === c.id && !["scratched", "cancelled"].includes(x.status)).length;
    const first = classes.rows.find((x) => x.id === c.rides_on);
    const split = c.gaps?.length ? `${c.gaps.join(", ")}s gaps` : `${c.d_split}s split`;
    return (
      <article aria-labelledby={`c-${c.id}`} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
        <div className="flex flex-wrap items-start gap-2">
          <div className="min-w-0 flex-1">
            <h3 id={`c-${c.id}`} className="long-text">{c.name}</h3>
            <p className="text-[15px] text-muted">{[c.division_count > 1 ? `${c.division_count}D, ${split}` : null, c.discipline, c.starts_at ? whenIn(c.starts_at, tz) : null].filter(Boolean).join(" · ")}</p>
            {first && <p className="text-[15px] font-semibold"><span>{ROUND_WORDS[c.rides_as ?? ""]}</span> · {first.name}{Number(c.parent_share_pct) > 0 && <> · {Number(c.parent_share_pct)}% <span>of its purse</span></>}</p>}
          </div>
          <Badge tone={c.status === "final" ? "ok" : "neutral"}>{CLASS_STATUS[c.status] ?? c.status}</Badge>
        </div>
        <dl className="grid grid-cols-2 gap-2 md:grid-cols-5">
          {[["Entry fee", money(c.entry_fee_cents)], ["Added", money(c.added_money_cents)], ["Payback", c.payback_pct == null ? "By rule" : `${c.payback_pct}%`], ["Entries", String(n)], ["Purse now", p ? money(p.purse_cents) : "–"]].map(([k, v]) => (
            <div key={k} className="rounded-[12px] bg-side px-3 py-2"><dt className="text-[13.5px] text-muted">{k}</dt><dd className="text-[18px] font-bold num">{v}</dd></div>
          ))}
        </dl>
        <PayoutPlan k={c} ruleOk={p?.nbha_rule_ok ?? null} />
        {!c.rides_on && <RoundPanel eventId={eventId} k={c} classes={classes.rows} entries={entries.rows} />}
        <PayeesPanel eventId={eventId} k={c} />
        <div className="flex flex-wrap gap-2">
          {["open", "closed"].includes(c.status) && (
            <OfficeForm action={classStatusAction} hidden={{ event: eventId, class: c.id, to: c.status === "open" ? "closed" : "open" }} variant="secondary" size="sm" reset={false} inline
              submit={<>{c.status === "open" ? "Close entries" : "Open entries"}<span className="sr-only">: {c.name}</span></>} label={`Entries for ${c.name}`} />
          )}
          {n === 0 && !classes.rows.some((x) => x.rides_on === c.id) && <RemoveButton eventId={eventId} table="classes" id={c.id} what={c.name} />}
        </div>
        <details className="rounded-[12px] border border-line px-3 py-2">
          <summary className="min-h-11 cursor-pointer content-center font-semibold">Change this class<span className="sr-only">: {c.name}</span></summary>
          <OfficeForm action={updateClassAction} hidden={{ event: eventId, class: c.id }} submit="Save class" reset={false} className="mt-3" label={`Change ${c.name}`}>
            <ClassFields registries={registries} k={c} tz={tz} p={`c${c.id}`} />
          </OfficeForm>
        </details>
      </article>
    );
  };
  return (
    <div className="grid gap-6">
      <section aria-labelledby="cl-h" className="grid gap-3">
        <h2 id="cl-h">Classes</h2>
        {!classes.rows.length ? <><EmptyState icon="flag" title="No classes yet" body="Add your first class below: fee, added money, payback and how many divisions." /><TemplatePicker eventId={eventId} /></> : (
          <ul className="grid gap-3">
            {classes.rows.filter((c) => !c.rides_on).map((c) => (
              <li key={c.id} className="grid gap-3">
                {card(c)}
                {classes.rows.some((x) => x.rides_on === c.id) && (
                  <ul aria-label={`Rounds and pots of ${c.name}`} className="ml-3 grid gap-3 border-l-4 border-line pl-3">
                    {classes.rows.filter((x) => x.rides_on === c.id).map((x) => <li key={x.id}>{card(x)}</li>)}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
        <Card>
          <h3 className="mb-3">Add a class</h3>
          <OfficeForm action={addClassAction} hidden={{ event: eventId }} submit="Add class" label="Add a class">
            <ClassFields registries={registries} tz={tz} p="new" />
          </OfficeForm>
        </Card>
      </section>

      <section aria-labelledby="ex-h" className="grid gap-3">
        <h2 id="ex-h">Stalls and extras price list</h2>
        {!extras.rows.length ? <p className="text-[15.5px] text-muted">No extras yet. Add stalls, RV spots, shavings or sidepots riders can add to their entry.</p> : (
          <ul className="grid gap-2">
            {extras.rows.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-card px-3 py-2">
                <span className="min-w-0 flex-1"><strong>{x.label}</strong> · {label(EXTRA_KINDS, x.kind)}{x.qty_available != null ? ` · ${x.qty_available} available` : ""}</span>
                <span className="num font-semibold">{money(x.price_cents)}{x.per_night ? " a night" : ""}</span>
                <RemoveButton eventId={eventId} table="event_extras" id={x.id} what={x.label} />
              </li>
            ))}
          </ul>
        )}
        <Card>
          <OfficeForm action={addExtraAction} hidden={{ event: eventId }} submit="Add to price list" variant="secondary" label="Add an extra">
            <div className="grid gap-3 md:grid-cols-[1fr_2fr_1fr_1fr]">
              <Field label="What" htmlFor="x-kind"><Select id="x-kind" name="kind" defaultValue="stall">{EXTRA_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
              <Field label="Name on the list" htmlFor="x-label"><TextInput id="x-label" name="label" required maxLength={120} placeholder="Stall, per night" /></Field>
              <Field label="Price ($)" htmlFor="x-price"><TextInput id="x-price" name="price" inputMode="decimal" required /></Field>
              <Field label="How many (optional)" htmlFor="x-qty"><TextInput id="x-qty" name="qty" inputMode="numeric" /></Field>
            </div>
            <label className="flex min-h-12 items-start gap-3"><input type="checkbox" name="per_night" className="mt-1 h-5 w-5 shrink-0" /><span>Priced per night</span></label>
          </OfficeForm>
        </Card>
      </section>
    </div>
  );
}
