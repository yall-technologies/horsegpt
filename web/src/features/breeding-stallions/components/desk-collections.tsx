import { ActionForm } from "@/components/breeding/action-form";
import { Disclosure, GuidanceNote, Section } from "@/components/breeding/bits";
import { SemenLog } from "@/components/breeding/semen-log";
import { Field, Select, TextInput } from "@/components/care/fields";
import { stallionRecordAction } from "@/app/(app)/breeding/actions-ops";
import { listBreedingRecords } from "@/lib/data/breeding";
import type { Breeding } from "@/lib/data/breeding-types";
import { listSemenLog } from "@/lib/data/semen-log";
import { ErrorState } from "@core/ui/error-state";
import { DeskRecordFields } from "./desk-record-fields";
import { DeskRecordRow } from "./desk-record-row";
import { DeskStock } from "./desk-stock";
import { yearOf } from "../domain/year-of";

export async function DeskCollections({ stallion, today, breedings }: { stallion: string; today: string; breedings: Breeding[] }) {
  const [recs, semen] = await Promise.all([listBreedingRecords([stallion]), listSemenLog(stallion)]);
  const rows = recs.rows.filter((r) => ["collection", "semen_shipment", "semen_order"].includes(r.kind)).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
  const year = yearOf(today);
  return (
    <>
      <DeskStock stallion={stallion} />
      <Section id="coll-h" title="Collections and shipments">
        {recs.state === "error" && <ErrorState title="Records can't be read right now" body="Try again in a minute." />}
        {!rows.length ? <p className="text-muted">Nothing logged yet. Log his first collection below.</p>
          : <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">{rows.map((r) => <DeskRecordRow key={r.id} r={r} today={today} />)}</ul>}
        <div className="grid gap-2">
          <Disclosure summary="Log a collection">
            <ActionForm action={stallionRecordAction} submit="Save collection" hidden={{ stallion, step: "collection" }}><DeskRecordFields today={today} p="col" /></ActionForm>
          </Disclosure>
          <Disclosure summary="Log a shipment">
            <ActionForm action={stallionRecordAction} submit="Save shipment" hidden={{ stallion, step: "shipment" }}>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Booking" htmlFor="sh-b"><Select id="sh-b" name="breeding" defaultValue="">
                  <option value="">Not linked</option>{breedings.filter((b) => b.season_year >= year).map((b) => <option key={b.id} value={b.id}>{b.mare_name ?? "Mare"} ({b.season_year})</option>)}</Select></Field>
                <Field label="Shipped to (mare or farm)" htmlFor="sh-to"><TextInput id="sh-to" name="to" maxLength={120} autoComplete="off" /></Field>
                <Field label="Carrier" htmlFor="sh-c"><TextInput id="sh-c" name="carrier" maxLength={80} autoComplete="off" /></Field>
                <Field label="Tracking number" htmlFor="sh-t"><TextInput id="sh-t" name="tracking" maxLength={80} autoComplete="off" /></Field>
              </div>
              <DeskRecordFields today={today} p="ship" />
            </ActionForm>
          </Disclosure>
          <GuidanceNote>A cooled dose is often about 500 million progressively motile sperm, shipped at 35 to 46 °F. Ask your vet or repro lab.</GuidanceNote>
        </div>
      </Section>
      {semen.state === "error" ? <ErrorState title="The collection log can't be read right now" body="Nothing is lost. Try again in a minute." />
        : semen.state === "missing" ? null
          : <SemenLog animalId={stallion} rows={semen.rows} today={today} bookings={breedings.length} />}
    </>
  );
}
