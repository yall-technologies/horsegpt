import { shortDate } from "@/lib/care-dates";
import { ENTRY_KINDS, semenTotals, type SemenEntry } from "@/lib/data/semen-log";
import { money } from "@/lib/data/breeding";
import { Field, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/breeding/action-form";
import { Disclosure, Fact, Section } from "@/components/breeding/bits";
import { semenDeleteAction, semenEntryAction } from "@/app/(app)/breeding/stallion/semen-actions";

const KIND_WORD: Record<string, string> = Object.fromEntries(ENTRY_KINDS.map(([k, l]) => [k, l.replace(/ \(.*\)/, "")]));

/** Collection and straw log for one stallion: where he is collected, straws made and on hand, shipped and used, bills, breedings. */
export function SemenLog({ animalId, rows, today, bookings }: { animalId: string; rows: SemenEntry[]; today: string; bookings: number }) {
  const t = semenTotals(rows);
  const next = rows.filter((r) => r.entry_kind === "collection" && r.on_date >= today).sort((a, b) => a.on_date.localeCompare(b.on_date))[0];
  return (
    <Section id="semen-h" title="Collection log" sub="Where he's collected, straws on hand, what was shipped or used, and the bills. Upcoming collection days show on your calendar.">
      <dl className="grid grid-cols-2 gap-3 rounded-[16px] border border-line bg-card p-4 md:grid-cols-4 md:p-5">
        <Fact label="Straws on hand"><span className="num">{t.onHand}</span></Fact>
        <Fact label="Made in total"><span className="num">{t.collected}</span></Fact>
        <Fact label="Shipped or used"><span className="num">{t.shipped + t.used}</span></Fact>
        <Fact label="Bills logged"><span className="num">{money(t.costCents)}</span></Fact>
        <Fact label="Breedings (bookings)"><span className="num">{bookings}</span></Fact>
        <Fact label="Last collected">{t.lastCollected ? shortDate(t.lastCollected, today) : "Not yet"}</Fact>
        <Fact label="Collected at">{t.lastFacility ?? "Not set"}</Fact>
        <Fact label="Next collection">{next ? `${shortDate(next.on_date, today)}${next.facility ? ` at ${next.facility}` : ""}` : "None planned"}</Fact>
      </dl>
      {t.onHand < 0 && <p className="rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2 text-[15px]">More straws are logged out than in. Add the collection you&apos;re missing, or check the numbers.</p>}

      {rows.length === 0 ? <p className="text-muted">Nothing logged yet.</p> : (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
          {rows.slice(0, 40).map((r) => (
            <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-3 md:px-5">
              <div className="min-w-0">
                <p className="font-semibold long-text">{KIND_WORD[r.entry_kind] ?? r.entry_kind} · <span className="num">{shortDate(r.on_date, today)}</span></p>
                <p className="text-[15px] text-muted num long-text">{[
                  r.straws != null ? `${r.straws} straw${r.straws === 1 ? "" : "s"}` : null,
                  r.facility, r.mare_name ? `mare ${r.mare_name}` : null, r.cost_cents != null ? money(r.cost_cents) : null, r.note,
                ].filter(Boolean).join(" · ")}</p>
              </div>
              <ActionForm action={semenDeleteAction} sure="Tap again to remove" submit="Remove" icon="trash" variant="secondary" hidden={{ entry: r.id, stallion: animalId }} className="flex items-center gap-2" />
            </li>
          ))}
        </ul>
      )}
      <Disclosure summary="Log a collection, shipment, breeding or bill">
        <ActionForm action={semenEntryAction} submit="Save" hidden={{ stallion: animalId }}>
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="What happened" htmlFor="sl-kind"><Select id="sl-kind" name="kind" defaultValue="collection">{ENTRY_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
            <Field label="Date" htmlFor="sl-on" hint="A future date puts a collection on your calendar."><TextInput id="sl-on" name="on" type="date" defaultValue={today} /></Field>
            <Field label="Where (facility or town)" htmlFor="sl-fac"><TextInput id="sl-fac" name="facility" maxLength={120} autoComplete="off" placeholder="South Valley" /></Field>
            <Field label="Straws" htmlFor="sl-straws" hint="Made, shipped, used or lost. Leave empty for a bill only."><TextInput id="sl-straws" name="straws" inputMode="numeric" maxLength={8} autoComplete="off" /></Field>
            <Field label="Bill in dollars" htmlFor="sl-cost"><TextInput id="sl-cost" name="cost" inputMode="decimal" maxLength={12} autoComplete="off" /></Field>
            <Field label="Mare (shipped or used)" htmlFor="sl-mare"><TextInput id="sl-mare" name="mare" maxLength={120} autoComplete="off" /></Field>
            <Field label="Note" htmlFor="sl-note" className="md:col-span-2"><TextInput id="sl-note" name="note" maxLength={1000} autoComplete="off" /></Field>
          </div>
        </ActionForm>
      </Disclosure>
    </Section>
  );
}
