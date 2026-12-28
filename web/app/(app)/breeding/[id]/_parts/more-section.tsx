import Link from "next/link";
import { shortDate } from "@/lib/care-dates";
import { semenQuality } from "@/lib/breeding/dates";
import { horseLabel, listBreedingContracts, money, myHorses, type Breeding, type BreedingRecord } from "@/lib/data/breeding";
import { Field, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/breeding/action-form";
import { Disclosure, Fact, GuidanceNote, Section } from "@/components/breeding/bits";
import { embryoAction, feeAction, semenAction, statusAction } from "../../actions-ops";
import { n } from "./timeline-lib";

type Props = {
  b: Breeding; hidden: Record<string, string>; today: string; mareName: string; semen: BreedingRecord[]; payments: BreedingRecord[];
  recipients: Awaited<ReturnType<typeof myHorses>>["rows"]; contracts: Awaited<ReturnType<typeof listBreedingContracts>>["rows"];
  /** Which side I'm on: on a booking a member asked for, only the stallion's side sets and settles the fee. */
  side: "mare" | "stallion" | null;
};

export function MoreSection({ b, hidden, today, mareName, semen, payments, recipients, contracts, side }: Props) {
  const asked = Boolean(b.asked_at);
  const settlesFee = !asked || side === "stallion";
  const closed = b.booking_state === "declined" || b.booking_state === "withdrawn";
  return (
      <Section id="more-h" title="Semen, recipient, contract and fee">
        <div className="grid gap-2">
          {b.method !== "live_cover" && (
            <Disclosure summary={semen.length ? `Semen order and arrival (${semen.length} logged)` : "Semen order and arrival"}>
              {semen.length > 0 && (
                <ul className="mb-4 grid gap-2">
                  {semen.map((s) => {
                    const q = s.kind === "semen_shipment" ? semenQuality({ kind: b.method === "frozen" ? "frozen" : "fresh_cooled", motilityPct: n(s.details.motility_pct), concentrationMPerMl: n(s.details.concentration_m_per_ml), volumeMl: n(s.details.volume_ml), arrivalTempF: n(s.details.arrival_temp_f) }) : null;
                    return (
                      <li key={s.id} className="rounded-[12px] border border-line bg-side px-3 py-2">
                        <p className="font-semibold">{s.title} · {shortDate(s.occurred_on, today)}</p>
                        {q && <ul className="mt-1 list-disc pl-5 text-[15px]">{q.points.map((p) => <li key={p}>{p}</li>)}</ul>}
                      </li>
                    );
                  })}
                </ul>
              )}
              <ActionForm action={semenAction} submit="Save" hidden={hidden}>
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Step" htmlFor="s-step"><Select id="s-step" name="step" defaultValue={semen.some((s) => s.kind === "semen_order") ? "arrived" : "ordered"}><option value="ordered">Ordered</option><option value="arrived">Arrived (quality check)</option></Select></Field>
                  <Field label="Date" htmlFor="s-on"><TextInput id="s-on" name="on" type="date" max={today} defaultValue={today} /></Field>
                  <Field label="Doses" htmlFor="s-doses"><TextInput id="s-doses" name="doses" inputMode="numeric" maxLength={2} /></Field>
                  <Field label="Carrier and tracking" htmlFor="s-car"><TextInput id="s-car" name="carrier" maxLength={80} autoComplete="off" /></Field>
                  <Field label="Progressive motility (%)" htmlFor="s-mot"><TextInput id="s-mot" name="motility_pct" inputMode="numeric" maxLength={3} /></Field>
                  <Field label="Concentration (million per mL)" htmlFor="s-conc"><TextInput id="s-conc" name="concentration" inputMode="decimal" maxLength={6} /></Field>
                  <Field label="Volume (mL)" htmlFor="s-vol"><TextInput id="s-vol" name="volume_ml" inputMode="decimal" maxLength={6} /></Field>
                  <Field label="Box temperature on arrival (°F)" htmlFor="s-t"><TextInput id="s-t" name="arrival_temp_f" inputMode="decimal" maxLength={5} /></Field>
                </div>
                <GuidanceNote>Cooled semen is usually wanted at 30% progressive motility or more, 35 to 46 °F in the box, and about 500 million moving sperm per dose. Ask your vet.</GuidanceNote>
              </ActionForm>
            </Disclosure>
          )}
          <Disclosure summary={b.recipient_name ? `Embryo transfer: carried by ${b.recipient_name}` : "Embryo transfer: recipient mare"}>
            <ActionForm action={embryoAction} submit="Save recipient" hidden={hidden}>
              <p className="text-[15px] text-muted">The donor is {mareName}. The recipient carries the foal; checks and the due date follow her pregnancy.</p>
              <div className="grid gap-4 md:grid-cols-2">
                {recipients.length > 0 && (
                  <Field label="One of my mares" htmlFor="et-a"><Select id="et-a" name="recipient_animal_id" defaultValue={b.recipient_animal_id ?? ""}>
                    <option value="">Not one of mine</option>{recipients.map((h) => <option key={h.id} value={h.id}>{horseLabel(h)}</option>)}</Select></Field>
                )}
                <Field label="Or her name or number" htmlFor="et-n"><TextInput id="et-n" name="recipient_name" maxLength={120} defaultValue={b.recipient_animal_id ? "" : b.recipient_name ?? ""} autoComplete="off" /></Field>
              </div>
            </ActionForm>
          </Disclosure>
          <Disclosure summary={`Contract and stud fee${b.fee_cents != null ? `: ${money(b.fee_paid_cents ?? 0)} of ${money(b.fee_cents)} paid` : ""}`}>
            <div className="grid gap-5">
              <dl className="grid grid-cols-3 gap-3">
                <Fact label="Stud fee">{money(b.fee_cents)}</Fact>
                <Fact label="Paid so far">{money(b.fee_paid_cents ?? 0)}</Fact>
                <Fact label="Still owed">{b.fee_cents != null ? money(Math.max(0, b.fee_cents - (b.fee_paid_cents ?? 0))) : "Not set"}</Fact>
              </dl>
              {payments.length > 0 && (
                <ul className="grid gap-1 text-[15px]">{payments.map((p) => <li key={p.id}>{shortDate(p.occurred_on, today)}: {money(Number(p.details.payment_cents))}{p.details.paid_by ? ` by ${String(p.details.paid_by)}` : ""}</li>)}</ul>
              )}
              {!settlesFee ? <p className="text-[15px]">The stallion&apos;s side sets the fee and marks it paid. Pay them directly; HorseGPT doesn&apos;t take the payment.</p> : <>
              <ActionForm action={feeAction} submit="Save fee and contract" hidden={{ ...hidden, step: "fee" }} resetOnSave={false} variant="secondary">
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Stud fee (dollars)" htmlFor="fee-c"><TextInput id="fee-c" name="fee" inputMode="decimal" maxLength={12} defaultValue={b.fee_cents != null ? String(b.fee_cents / 100) : ""} /></Field>
                  <Field label="Breeding contract" htmlFor="fee-k" hint={contracts.length ? undefined : <>No breeding contracts yet. <Link href="/areas/money">Add one in money and contracts</Link>.</>}>
                    <Select id="fee-k" name="contract_id" defaultValue={b.contract_id ?? ""} aria-describedby={contracts.length ? undefined : "fee-k-hint"}>
                      <option value="">None linked</option>{contracts.map((c) => <option key={c.id} value={c.id}>{c.title} ({c.status})</option>)}</Select></Field>
                </div>
              </ActionForm>
              <h3 className="border-t border-line pt-4">Record a payment</h3>
              <ActionForm action={feeAction} submit="Record payment" hidden={{ ...hidden, step: "payment" }}>
                <div className="grid gap-4 md:grid-cols-3">
                  <Field label="Amount paid" htmlFor="pay-a"><TextInput id="pay-a" name="amount" inputMode="decimal" maxLength={12} required /></Field>
                  <Field label="Paid on" htmlFor="pay-on"><TextInput id="pay-on" name="on" type="date" max={today} defaultValue={today} /></Field>
                  <Field label="How (optional)" htmlFor="pay-h"><TextInput id="pay-h" name="how" maxLength={40} placeholder="Check, transfer…" /></Field>
                </div>
                <p className="text-[15px] text-muted">HorseGPT doesn&apos;t take payment; you pay the stallion side directly. This keeps your own record.</p>
              </ActionForm>
              </>}
            </div>
          </Disclosure>
          {b.status !== "foaled" && !closed && (
            <Disclosure summary="Change status">
              <ActionForm action={statusAction} submit="Change status" hidden={hidden} variant="secondary">
                <Field label="Status" htmlFor="st"><Select id="st" name="status" defaultValue={b.status === "booked" ? "booked" : "open"}>
                  <option value="booked">Booked</option><option value="bred">Bred, not checked</option><option value="open">Not in foal</option><option value="lost">Lost the pregnancy</option>{!(asked && b.status === "booked") && <option value="cancelled">Cancelled</option>}</Select></Field>
              </ActionForm>
            </Disclosure>
          )}
        </div>
      </Section>
  );
}
