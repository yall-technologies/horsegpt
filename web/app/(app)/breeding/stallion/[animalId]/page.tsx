import { cache } from "react";
import { pageTitle } from "@core/data/page-title";
import Link from "next/link";
import { shortDate, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { lastBred, semenQuality } from "@/lib/breeding/dates";
import { METHODS, getStallion, horseLabel, listBreedingRecords, listBreedings, methodLabel, money } from "@/lib/data/breeding";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/breeding/action-form";
import { Disclosure, Fact, GuidanceNote, Section, StatusBadge } from "@/components/breeding/bits";
import { listSemenLog } from "@/lib/data/semen-log";
import { SemenLog } from "@/components/breeding/semen-log";
import { stallionDetailsAction, stallionRecordAction } from "../../actions-ops";

const readStallion = cache(getStallion);
export const generateMetadata = pageTitle<{ animalId: string }>("My stallion", async ({ animalId }) => {
  const { horse } = await readStallion(animalId);
  return horse && horseLabel(horse);
});

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

// My stallion: bookings (mares booked to him, mine and other members'), collections, shipments, fee and standing.
export default async function StallionPage({ params }: { params: Promise<{ animalId: string }> }) {
  const { animalId } = await params;
  const tz = await getTz();
  const today = todayIn(tz);
  const thisYear = Number(today.slice(0, 4));
  const s = await readStallion(animalId);
  if (s.state === "error") return <div className="mx-auto mt-4 max-w-[900px]"><ErrorState title="This stallion didn't load" body="Nothing is lost. Try again in a minute." /></div>;
  if (!s.horse) return <EmptyState className="mx-auto mt-4 max-w-[900px]" icon="horse" title="Not one of your stallions" body="Only the owner sees a stallion's bookings and collections." action={{ label: "Back to breeding", href: "/breeding" }} />;
  const h = s.horse;
  const d = s.details;
  const [bookings, recs, semen] = await Promise.all([listBreedings({ stallionId: h.id }), listBreedingRecords([h.id]), listSemenLog(h.id)]);
  const collections = recs.rows.filter((r) => r.kind === "collection");
  const shipments = recs.rows.filter((r) => r.kind === "semen_shipment" || r.kind === "semen_order");
  const season = bookings.rows.filter((b) => b.season_year >= thisYear);
  const owed = season.reduce((a, b) => a + Math.max(0, (b.fee_cents ?? 0) - (b.fee_paid_cents ?? 0)), 0);
  const name = horseLabel(h);

  return (
    <div className="mx-auto grid max-w-[900px] gap-6">
      <p><Link href="/breeding" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Breeding</Link></p>
      <PageHeader title={name} sub={[h.breed, h.color, h.foal_year ? `foaled ${h.foal_year}` : null].filter(Boolean).join(" · ") || "Your stallion"}
        action={<ButtonLink href={`/breeding/new?stallion=${h.id}`} variant="primary" icon="plus">Add a booking</ButtonLink>} />

      <dl className="grid grid-cols-2 gap-3 rounded-[16px] border border-line bg-card p-4 md:grid-cols-4 md:p-5">
        <Fact label="Stud fee">{d?.fee_cents != null ? `${money(d.fee_cents)}${d.fee_year ? ` (${d.fee_year})` : ""}` : "Not set"}</Fact>
        <Fact label="Bookings this season">{season.length}</Fact>
        <Fact label="Fees still owed">{money(owed)}</Fact>
        <Fact label="Directory">{d?.accepting_bookings ? "Taking bookings" : "Hidden"}</Fact>
      </dl>

      <Section id="book-h" title="Bookings" sub="Mares booked to him. Other members' mares show by the name they gave.">
        {bookings.state === "error" ? <ErrorState title="Bookings can't be read right now" body="Try again in a minute." />
          : !bookings.rows.length ? <EmptyState icon="heart" title="No bookings yet" body="Bookings from members come in when he's taking bookings in the directory. You can add one yourself too." action={{ label: "Add a booking", href: `/breeding/new?stallion=${h.id}` }} />
          : (
            <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
              {bookings.rows.map((b) => {
                const lb = lastBred(b.bred_dates);
                return (
                  <li key={b.id}>
                    <Link href={`/breeding/${b.id}`} className="flex min-h-16 flex-wrap items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-side md:px-5">
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2"><span className="font-semibold long-text">{b.mare_name ?? "Mare"}</span><StatusBadge status={b.status} /></span>
                        <span className="block text-[15px] text-muted">{b.season_year} · {methodLabel(b.method)}{lb ? ` · bred ${shortDate(lb, today)}` : ""}{b.fee_cents != null ? ` · ${money(b.fee_paid_cents ?? 0)} of ${money(b.fee_cents)} paid` : ""}</span>
                      </span>
                      <Icon name="chevronRight" className="text-muted" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
      </Section>

      <Section id="coll-h" title="Collections and shipments">
        {recs.state === "error" && <ErrorState title="Records can't be read right now" body="Try again in a minute." />}
        {!collections.length && !shipments.length ? <p className="text-muted">Nothing logged yet.</p> : (
          <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
            {[...collections, ...shipments].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)).map((r) => {
              const q = r.kind === "collection" && n(r.details.motility_pct) != null ? semenQuality({ kind: "fresh", motilityPct: n(r.details.motility_pct), concentrationMPerMl: n(r.details.concentration_m_per_ml), volumeMl: n(r.details.volume_ml) }) : null;
              return (
                <li key={r.id} className="grid gap-0.5 px-4 py-3 md:px-5">
                  <p className="font-semibold long-text">{r.title ?? (r.kind === "collection" ? "Collection" : "Shipment")} · <span className="num">{shortDate(r.occurred_on, today)}</span></p>
                  <p className="text-[15px] text-muted num">{[
                    n(r.details.motility_pct) != null ? `${r.details.motility_pct}% motile` : null,
                    n(r.details.concentration_m_per_ml) != null ? `${r.details.concentration_m_per_ml} million/mL` : null,
                    n(r.details.volume_ml) != null ? `${r.details.volume_ml} mL` : null,
                    n(r.details.doses) != null ? `${r.details.doses} doses` : null,
                    r.details.carrier ? String(r.details.carrier) : null,
                  ].filter(Boolean).join(" · ")}</p>
                  {q && q.points.length > 1 && <p className="text-[15px]">{q.points.slice(1).join(" ")}{n(r.details.doses) ? ` Split ${r.details.doses} ways: about ${Math.round((n(r.details.motility_pct)! * n(r.details.concentration_m_per_ml)! * n(r.details.volume_ml)!) / 100 / n(r.details.doses)!).toLocaleString("en-US")} million a dose.` : ""}</p>}
                </li>
              );
            })}
          </ul>
        )}
        <div className="grid gap-2">
          <Disclosure summary="Log a collection">
            <ActionForm action={stallionRecordAction} submit="Save collection" hidden={{ stallion: h.id, step: "collection" }}>
              <RecordFields today={today} p="col" />
            </ActionForm>
          </Disclosure>
          <Disclosure summary="Log a shipment">
            <ActionForm action={stallionRecordAction} submit="Save shipment" hidden={{ stallion: h.id, step: "shipment" }}>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Booking" htmlFor="sh-b"><Select id="sh-b" name="breeding" defaultValue="">
                  <option value="">Not linked</option>{season.map((b) => <option key={b.id} value={b.id}>{b.mare_name ?? "Mare"} ({b.season_year})</option>)}</Select></Field>
                <Field label="Shipped to (mare or farm)" htmlFor="sh-to"><TextInput id="sh-to" name="to" maxLength={120} autoComplete="off" /></Field>
                <Field label="Carrier" htmlFor="sh-c"><TextInput id="sh-c" name="carrier" maxLength={80} autoComplete="off" /></Field>
                <Field label="Tracking number" htmlFor="sh-t"><TextInput id="sh-t" name="tracking" maxLength={80} autoComplete="off" /></Field>
              </div>
              <RecordFields today={today} p="ship" />
            </ActionForm>
          </Disclosure>
          <GuidanceNote>A cooled dose is often about 500 million progressively motile sperm, shipped at 35 to 46 °F. Ask your vet or repro lab.</GuidanceNote>
        </div>
      </Section>

      {semen.state === "error" ? <ErrorState title="The collection log can't be read right now" body="Nothing is lost. Try again in a minute." />
        : semen.state === "missing" ? null
        : <SemenLog animalId={h.id} rows={semen.rows} today={today} bookings={bookings.rows.length} />}

      <Section id="stand-h" title="Fee and standing">
        <ActionForm action={stallionDetailsAction} submit="Save" hidden={{ stallion: h.id }} resetOnSave={false} variant="secondary">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Stud fee (dollars)" htmlFor="sd-fee"><TextInput id="sd-fee" name="fee" inputMode="decimal" maxLength={12} defaultValue={d?.fee_cents != null ? String(d.fee_cents / 100) : ""} /></Field>
            <Field label="Fee year" htmlFor="sd-y"><TextInput id="sd-y" name="fee_year" inputMode="numeric" maxLength={4} defaultValue={String(d?.fee_year ?? thisYear + 1)} /></Field>
            <Field label="Standing at" htmlFor="sd-st"><TextInput id="sd-st" name="station_name" maxLength={120} defaultValue={d?.station_name ?? ""} autoComplete="off" /></Field>
            <Field label="Season" htmlFor="sd-se"><TextInput id="sd-se" name="season" maxLength={60} defaultValue={d?.season ?? ""} placeholder="Feb 15 to Jul 1" /></Field>
            <Field label="Fee note" htmlFor="sd-n" className="md:col-span-2"><TextInput id="sd-n" name="fee_note" maxLength={300} defaultValue={d?.fee_note ?? ""} /></Field>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-[15px] font-semibold">Methods</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {METHODS.map(([k, label]) => (
                <label key={k} className="flex min-h-12 items-center gap-3 rounded-[12px] border border-line px-3">
                  <input type="checkbox" name="methods" value={k} defaultChecked={d?.methods?.includes(k)} className="h-5 w-5 accent-[var(--color-teal)]" />{label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="accepting" defaultChecked={d?.accepting_bookings ?? false} className="h-5 w-5 accent-[var(--color-teal)]" />
            <span><span className="font-semibold">Taking bookings.</span> Members can find him in the stallion directory and send a request.</span></label>
          {d?.incentives?.length ? <p className="text-[15px] text-muted">Incentives on file: {d.incentives.join(", ")}.</p> : null}
        </ActionForm>
      </Section>
    </div>
  );
}

function RecordFields({ today, p }: { today: string; p: string }) {
  return (
    <>
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Date" htmlFor={`${p}-r-on`}><TextInput id={`${p}-r-on`} name="on" type="date" max={today} defaultValue={today} /></Field>
        <Field label="Progressive motility (%)" htmlFor={`${p}-r-m`}><TextInput id={`${p}-r-m`} name="motility_pct" inputMode="numeric" maxLength={3} /></Field>
        <Field label="Concentration (million/mL)" htmlFor={`${p}-r-c`}><TextInput id={`${p}-r-c`} name="concentration" inputMode="decimal" maxLength={6} /></Field>
        <Field label="Volume (mL)" htmlFor={`${p}-r-v`}><TextInput id={`${p}-r-v`} name="volume_ml" inputMode="decimal" maxLength={6} /></Field>
        <Field label="Doses" htmlFor={`${p}-r-d`}><TextInput id={`${p}-r-d`} name="doses" inputMode="numeric" maxLength={3} /></Field>
      </div>
      <Field label="Notes" htmlFor={`${p}-r-n`}><TextArea id={`${p}-r-n`} name="notes" maxLength={1000} /></Field>
    </>
  );
}
