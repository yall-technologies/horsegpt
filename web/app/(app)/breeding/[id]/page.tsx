import type { Metadata } from "next";
import Link from "next/link";
import { longDate, shortDate, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import {
  ageMonths, checkPlan, countdown, dayDiff, dueFrom, foalHeat, foalMilestones, growthWords, iggFlag, lastBred, nextHeat, semenQuality,
  typicalWeight,
} from "@/lib/breeding/dates";
import {
  getBreeding, horseLabel, isMareLike, listBreedingContracts, listBreedingRecords, methodLabel, money, myHorses, recordsFor,
  type Breeding, type BreedingRecord,
} from "@/lib/data/breeding";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm, QuickCheck } from "@/components/breeding/action-form";
import { Disclosure, DueCountdown, Fact, GuidanceNote, Section, StatusBadge, daysWords } from "@/components/breeding/bits";
import { GrowthChart } from "@/components/breeding/growth-chart";
import {
  addBredDateAction, addCheckAction, addFoalMilestoneAction, addHeatAction, embryoAction, feeAction, recordFoalingAction, semenAction, statusAction,
} from "../actions";

import { need } from "@core/data/need";
export const metadata: Metadata = { title: "Breeding timeline" };

const KIND_WORDS: Record<string, string> = {
  heat_cycle: "Heat", breeding: "Bred", ultrasound: "Ultrasound", pregnancy_check: "Pregnancy check", foaling: "Foaling", foal_check: "Foal",
  foal_registration: "Registration", foal_watch_sign: "Foal watch", stallion_booking: "Stud fee", collection: "Collection", semen_shipment: "Semen arrived", semen_order: "Semen ordered",
};

// One breeding, start to finish: heat, breeding dates, checks, due date, foaling, foal milestones, contract and fee.
export default async function BreedingTimeline({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string; requested?: string; w4?: string; foaled?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const tz = await getTz();
  const today = todayIn(tz);
  const r = await getBreeding(id);
  if (r.state === "error") return <div className="mx-auto mt-4 max-w-[900px]"><ErrorState title="This breeding didn't load" body="Nothing is lost. Try again in a minute." /></div>;
  if (!r.row) {
    return <EmptyState className="mx-auto mt-4 max-w-[900px]" icon="heart" title={r.state === "missing" ? "Breeding records aren't switched on yet" : "No breeding here"}
      body="It may have been removed, or it belongs to someone else." action={{ label: "Back to breeding", href: "/breeding" }} />;
  }
  const b = r.row;
  const [horses, recs, contracts] = await Promise.all([
    myHorses(),
    listBreedingRecords([b.mare_animal_id, b.foal_animal_id, b.stallion_animal_id, b.recipient_animal_id]),
    listBreedingContracts(),
  ]);
  const mine = recordsFor(recs.rows, b.id);
  const heats = b.mare_animal_id ? recs.rows.filter((x) => x.kind === "heat_cycle" && x.animal_id === b.mare_animal_id) : [];
  const lb = lastBred(b.bred_dates);
  const live = b.status === "bred" || b.status === "in_foal";
  const due = lb ? { ...dueFrom(lb), ...(b.due_on ? { due: b.due_on } : {}) } : null;
  const count = live && lb ? countdown(b.due_on ? shiftBack(b.due_on) : lb, today) : null;
  const checks = mine.filter((x) => x.kind === "pregnancy_check" || x.kind === "ultrasound");
  const doneDays = lb ? checks.map((c) => dayDiff(lb, c.occurred_on)) : [];
  const plan = lb ? checkPlan(lb) : [];
  const nextPlanned = live ? plan.find((c) => c.recordKind !== "vaccine_note" && !doneDays.some((d) => Math.abs(d - c.day) <= 7) && dayDiff(c.on, today) <= 21) ?? null : null;
  const isMare = horses.rows.some((h) => h.id === b.mare_animal_id || (b.recipient_animal_id && h.id === b.recipient_animal_id));
  const mareName = b.mare_name ?? "Mare";
  const title = `${mareName} × ${b.stallion_name ?? "stallion"}`;
  const foalRecs = mine.filter((x) => x.kind === "foal_check" || x.kind === "foal_registration");
  const growth = b.foaled_on ? foalRecs.filter((x) => typeof x.details.weight_lb === "number").map((x) => ({ months: ageMonths(b.foaled_on!, x.occurred_on), lb: Number(x.details.weight_lb), on: x.occurred_on }))
    .sort((a, c) => a.months - c.months) : [];
  const timeline = buildTimeline(b, mine);
  const recipients = horses.rows.filter((h) => isMareLike(h) && h.id !== b.mare_animal_id);
  const semen = mine.filter((x) => x.kind === "semen_order" || x.kind === "semen_shipment");
  const payments = mine.filter((x) => x.kind === "stallion_booking" && typeof x.details.payment_cents === "number");
  const hidden = { breeding: b.id };

  return (
    <div className="mx-auto grid max-w-[900px] gap-6">
      <p><Link href="/breeding" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Breeding</Link></p>
      <PageHeader title={title} sub={<span className="inline-flex flex-wrap items-center gap-2"><StatusBadge status={b.status} /><span>{methodLabel(b.method)} · {b.season_year} season{b.recipient_name ? ` · carried by ${b.recipient_name}` : ""}</span></span>} />
      {sp.new && <p role="status" className="-mt-3 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2">Tracking started.{lb ? " The 14-day ultrasound is on your calendar." : " Add the breeding date once she's bred."}{sp.w4 ? " The fee and recipient mare will save once that part is switched on." : ""}</p>}
      {sp.new && b.status !== "cancelled" && b.status !== "foaled" && (
        <div className="-mt-3 flex flex-wrap items-center gap-3 rounded-[12px] border border-line bg-side px-3 py-2">
          <span className="min-w-0 flex-1 text-[15px]">Saved by mistake? One tap takes it back: the checks come off your calendar.</span>
          <ActionForm action={statusAction} submit="Undo this record" icon="close" hidden={{ ...hidden, status: "cancelled" }} variant="secondary" className="grid gap-2" />
        </div>
      )}
      {sp.foaled && b.status === "foaled" && (
        <p role="status" className="-mt-3 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2">
          Foaling saved. Welcome, {String(mine.find((x) => x.kind === "foaling")?.details.foal_name ?? "") || `little ${b.foal_sex && b.foal_sex !== "unknown" ? b.foal_sex : "one"}`}! IgG test, first shots, weaning and registration are on the calendar.
        </p>
      )}
      {sp.requested && <p role="status" className="-mt-3 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2">Booking request sent to the stallion side. Track her breeding here.</p>}
      {recs.state === "error" && <ErrorState title="Checks and records didn't load" body="The breeding is safe. Try again in a minute to see its records." />}

      {/* The one thing that matters now. */}
      <Card className="grid gap-4">
        {count && due ? (
          <>
            <DueCountdown count={count} due={due} today={today} />
            {(count.phase === "late" || count.phase === "foal_watch" || count.phase === "overdue" || count.phase === "past_range") && isMare && (
              <p><Link href="/breeding/watch" className="inline-flex min-h-12 items-center gap-2 font-semibold"><Icon name="eye" size={18} />Foal watch: log signs and night checks</Link></p>
            )}
            {nextPlanned && (
              <div className="grid gap-2 border-t border-line pt-3">
                <p><span className="text-muted">Next: </span><span className="font-semibold">{nextPlanned.label}</span> · <span className="num">{shortDate(nextPlanned.on, today)}, {daysWords(dayDiff(today, nextPlanned.on))}</span></p>
                <p className="text-[15px] text-muted">{nextPlanned.why}</p>
                {isMare && <QuickCheck action={addCheckAction} breedingId={b.id} open={dayDiff(today, nextPlanned.on) <= 3} kind={nextPlanned.recordKind === "ultrasound" ? "ultrasound" : "pregnancy_check"} />}
              </div>
            )}
            {!nextPlanned && isMare && <QuickCheck action={addCheckAction} breedingId={b.id} label="Log a pregnancy check" />}
          </>
        ) : b.status === "booked" ? (
          <div className="grid gap-3">
            <p className="text-[19px] font-bold">Booked, not bred yet</p>
            <p className="text-muted">Add the date when she&apos;s bred. The due date and checks follow from it.</p>
            <ActionForm action={addBredDateAction} submit="Save breeding date" hidden={hidden}>
              <Field label="Bred on" htmlFor="bd-on"><TextInput id="bd-on" name="on" type="date" max={today} required /></Field>
            </ActionForm>
          </div>
        ) : b.status === "foaled" && b.foaled_on ? (
          <div className="grid gap-1">
            <p className="text-[19px] font-bold">Foaled {longDate(b.foaled_on)}</p>
            <p>{[b.foal_sex && b.foal_sex !== "unknown" ? b.foal_sex.replace(/^./, (c) => c.toUpperCase()) : "Foal", b.foal_color?.toLowerCase()].filter(Boolean).join(", ")}
              {b.foal_animal_id ? <> · <Link href={`/horses/a-${b.foal_animal_id}`}>Open the foal&apos;s page</Link></> : null}</p>
            <p className="text-[15px] text-muted num">{Math.max(0, dayDiff(b.foaled_on, today))} days old · foal heat {shortDate(foalHeat(b.foaled_on).from, today)} to {shortDate(foalHeat(b.foaled_on).to, today)}</p>
          </div>
        ) : (
          <div className="grid gap-1">
            <p className="text-[19px] font-bold">{b.status === "open" ? "Not in foal this time" : b.status === "lost" ? "Pregnancy lost" : "Cancelled"}</p>
            {b.status === "open" && heats[0] && <p className="text-muted">Next heat likely around {shortDate(nextHeat(heats[0].occurred_on, today).on, today)}.</p>}
            {b.status === "open" && <p className="text-muted">Bred her again? Add the new date below and the countdown starts over.</p>}
          </div>
        )}
      </Card>

      {lb && live && (
        <Section id="plan-h" title="Check plan" sub="Common guidance from the last breeding date. Your vet's plan comes first.">
          <ol className="divide-y divide-line rounded-[16px] border border-line bg-card">
            {plan.map((c) => {
              const done = c.recordKind !== "vaccine_note" && doneDays.some((d) => Math.abs(d - c.day) <= 7);
              return (
                <li key={c.key} className="flex items-start gap-3 px-4 py-3 md:px-5">
                  <span aria-hidden="true" className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border ${done ? "border-ok bg-ok text-white" : "border-line bg-side"}`}>{done ? <Icon name="check" size={14} /> : null}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{c.label}{done ? <span className="sr-only"> (done)</span> : null}</p>
                    <p className="text-[15px] text-muted">{c.why}</p>
                  </div>
                  <span className="shrink-0 text-[15px] num">{shortDate(c.on, today)}</span>
                </li>
              );
            })}
          </ol>
        </Section>
      )}

      <Section id="tl-h" title="Timeline">
        {!timeline.length ? <p className="text-muted">Nothing logged yet.</p> : (
          <ol className="grid gap-0 border-l-2 border-line pl-4">
            {timeline.map((t) => (
              <li key={t.key} className="relative pb-4">
                <span aria-hidden="true" className="absolute -left-[23px] top-1.5 h-3 w-3 rounded-full border-2 border-teal bg-card" />
                <p className="text-[14px] text-muted num">{longDate(t.on)} · {t.kind}</p>
                <p className="font-semibold long-text">{t.title}</p>
                {t.note && <p className="text-[15px] long-text">{t.note}</p>}
              </li>
            ))}
          </ol>
        )}
      </Section>

      <Section id="add-h" title="Add to this breeding">
        <div className="grid gap-2">
          {isMare && (live || b.status === "open") && (
            <Disclosure summary="Pregnancy check or ultrasound, with details" id="check">
              <ActionForm action={addCheckAction} submit="Save check" hidden={hidden}>
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Kind" htmlFor="ck-kind"><Select id="ck-kind" name="kind" defaultValue="ultrasound"><option value="ultrasound">Ultrasound</option><option value="pregnancy_check">Pregnancy check (palpation or blood test)</option></Select></Field>
                  <Field label="Result" htmlFor="ck-res"><Select id="ck-res" name="result" defaultValue="in_foal"><option value="in_foal">In foal</option><option value="twins">Twins found</option><option value="open">Not in foal</option><option value="lost">Lost the pregnancy</option></Select></Field>
                  <Field label="Date" htmlFor="ck-on"><TextInput id="ck-on" name="on" type="date" max={today} defaultValue={today} /></Field>
                  <Field label="Vet (optional)" htmlFor="ck-vet"><TextInput id="ck-vet" name="vet" maxLength={120} autoComplete="off" /></Field>
                </div>
                <Field label="Notes" htmlFor="ck-notes"><TextArea id="ck-notes" name="notes" maxLength={1000} /></Field>
              </ActionForm>
            </Disclosure>
          )}
          {b.status !== "foaled" && b.status !== "cancelled" && (
            <Disclosure summary={b.status === "booked" ? "Breeding date" : "Another breeding date"}>
              <ActionForm action={addBredDateAction} submit="Save breeding date" hidden={hidden}>
                <Field label="Bred on" htmlFor="bd2-on" hint="The due date counts from the last date."><TextInput id="bd2-on" name="on" type="date" max={today} required aria-describedby="bd2-on-hint" /></Field>
              </ActionForm>
            </Disclosure>
          )}
          {isMare && b.mare_animal_id && (
            <Disclosure summary="Heat cycle">
              <ActionForm action={addHeatAction} submit="Save heat" hidden={{ mare: b.mare_animal_id, breeding: b.id }}>
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Came in heat on" htmlFor="h-on"><TextInput id="h-on" name="on" type="date" max={today} defaultValue={today} /></Field>
                  <Field label="Biggest follicle (mm, optional)" htmlFor="h-f"><TextInput id="h-f" name="follicle_mm" inputMode="numeric" maxLength={3} /></Field>
                </div>
                <Field label="Notes" htmlFor="h-n"><TextArea id="h-n" name="notes" maxLength={1000} /></Field>
                {heats.length > 0 && <p className="text-[15px] text-muted">Last heat {shortDate(need(heats[0], "heats[0]").occurred_on, today)}. Cycles run about 21 days (18 to 24).</p>}
              </ActionForm>
            </Disclosure>
          )}
          {live && (
            <Disclosure summary="Record foaling" open={count?.phase === "foal_watch" || count?.phase === "overdue"} id="foaling">
              <ActionForm action={recordFoalingAction} submit="Save foaling" hidden={hidden}>
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Foaled on" htmlFor="f-on"><TextInput id="f-on" name="on" type="date" max={today} defaultValue={today} /></Field>
                  <Field label="Outcome" htmlFor="f-out"><Select id="f-out" name="outcome" defaultValue="live"><option value="live">Live foal</option><option value="lost">Foal lost</option></Select></Field>
                  <Field label="Filly or colt" htmlFor="f-sex"><Select id="f-sex" name="sex" defaultValue="unknown"><option value="filly">Filly</option><option value="colt">Colt</option><option value="unknown">Not sure yet</option></Select></Field>
                  <Field label="Color (optional)" htmlFor="f-col"><TextInput id="f-col" name="color" maxLength={40} autoComplete="off" /></Field>
                  <Field label="Foal's name (optional)" htmlFor="f-name" hint="Adds the foal to My horses with the sire and dam." className="md:col-span-2"><TextInput id="f-name" name="foal_name" maxLength={120} autoComplete="off" aria-describedby="f-name-hint" /></Field>
                </div>
                <Field label="Notes" htmlFor="f-notes"><TextArea id="f-notes" name="notes" maxLength={1000} /></Field>
                <GuidanceNote>Foal stands within 1 hour, nurses within 2; placenta out within 3. Call your vet if any is late.</GuidanceNote>
              </ActionForm>
            </Disclosure>
          )}
        </div>
      </Section>

      {b.status === "foaled" && b.foaled_on && (
        <Section id="foal-h" title="Foal milestones and growth">
          <ul className="grid gap-2 md:grid-cols-2">
            {foalMilestones(b.foaled_on).filter((m) => m.key !== "stand").map((m) => {
              const done = foalRecs.find((x) => x.details.milestone === m.key || (m.key === "register" && x.kind === "foal_registration"));
              const igg = done && typeof done.details.igg_mg_dl === "number" ? iggFlag(Number(done.details.igg_mg_dl)) : null;
              return (
                <li key={m.key} className="rounded-[14px] border border-line bg-card px-4 py-3">
                  <p className="flex items-center gap-2 font-semibold">{done ? <Icon name="check" size={18} className="text-ok" /> : <Icon name="clock" size={18} className="text-muted" />}{m.label}<span className="sr-only">{done ? " (done)" : " (to do)"}</span></p>
                  <p className="text-[15px] text-muted">{done ? `Done ${shortDate(done.occurred_on, today)}${igg ? `: ${done.details.igg_mg_dl} mg/dL. ${igg.words}` : ""}` : `Around ${shortDate(m.on, today)}. ${m.why}`}</p>
                </li>
              );
            })}
          </ul>
          {growth.length > 0 && (
            <Card className="grid gap-3">
              <h3>Weight</h3>
              <GrowthChart points={growth} />
              <table className="w-full text-left text-[15px]">
                <caption className="sr-only">Weighings against the typical line</caption>
                <thead><tr className="text-muted"><th className="py-1 font-semibold">Date</th><th className="py-1 font-semibold">Age</th><th className="py-1 font-semibold">Weight</th><th className="py-1 font-semibold">Compared</th></tr></thead>
                <tbody>{growth.map((g) => <tr key={g.on} className="border-t border-line"><td className="py-1.5">{shortDate(g.on, today)}</td><td>{g.months.toFixed(1)} mo</td><td>{g.lb} lb</td><td>{growthWords(g.lb, typicalWeight(g.months, 1100))}</td></tr>)}</tbody>
              </table>
            </Card>
          )}
          <Disclosure summary="Log a foal milestone, weight or height" open={!foalRecs.length}>
            <ActionForm action={addFoalMilestoneAction} submit="Save" hidden={hidden}>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="What" htmlFor="m-k"><Select id="m-k" name="milestone" defaultValue="igg">
                  <option value="igg">IgG test</option><option value="vet">Vet check</option><option value="growth">Weight and height</option><option value="shots">First shots</option>
                  <option value="wean">Weaned</option><option value="register">Registered</option><option value="check">Other foal check</option></Select></Field>
                <Field label="Date" htmlFor="m-on"><TextInput id="m-on" name="on" type="date" max={today} defaultValue={today} /></Field>
                <Field label="IgG (mg/dL)" htmlFor="m-igg"><TextInput id="m-igg" name="igg" inputMode="numeric" maxLength={5} /></Field>
                <Field label="Weight (lb)" htmlFor="m-w"><TextInput id="m-w" name="weight_lb" inputMode="decimal" maxLength={6} /></Field>
                <Field label="Height (hands)" htmlFor="m-h"><TextInput id="m-h" name="height_hands" inputMode="decimal" maxLength={5} placeholder="12.2" /></Field>
                <Field label="Registry (when registered)" htmlFor="m-r"><TextInput id="m-r" name="registry" maxLength={60} placeholder="AQHA, APHA…" /></Field>
              </div>
              <Field label="Notes" htmlFor="m-n"><TextArea id="m-n" name="notes" maxLength={1000} /></Field>
            </ActionForm>
          </Disclosure>
        </Section>
      )}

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
              <ActionForm action={feeAction} submit="Save fee and contract" hidden={{ ...hidden, step: "fee" }} resetOnSave={false} variant="secondary">
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Stud fee (dollars)" htmlFor="fee-c"><TextInput id="fee-c" name="fee" inputMode="decimal" maxLength={12} defaultValue={b.fee_cents != null ? String(b.fee_cents / 100) : ""} /></Field>
                  <Field label="Breeding contract" htmlFor="fee-k" hint={contracts.rows.length ? undefined : <>No breeding contracts yet. <Link href="/areas/money">Add one in money and contracts</Link>.</>}>
                    <Select id="fee-k" name="contract_id" defaultValue={b.contract_id ?? ""} aria-describedby={contracts.rows.length ? undefined : "fee-k-hint"}>
                      <option value="">None linked</option>{contracts.rows.map((c) => <option key={c.id} value={c.id}>{c.title} ({c.status})</option>)}</Select></Field>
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
            </div>
          </Disclosure>
          {b.status !== "foaled" && (
            <Disclosure summary="Change status">
              <ActionForm action={statusAction} submit="Change status" hidden={hidden} variant="secondary">
                <Field label="Status" htmlFor="st"><Select id="st" name="status" defaultValue={b.status === "booked" ? "booked" : "open"}>
                  <option value="booked">Booked</option><option value="bred">Bred, not checked</option><option value="open">Not in foal</option><option value="lost">Lost the pregnancy</option><option value="cancelled">Cancelled</option></Select></Field>
              </ActionForm>
            </Disclosure>
          )}
        </div>
      </Section>
      {b.notes && <Section id="notes-h" title="Notes"><p className="whitespace-pre-line long-text">{b.notes}</p></Section>}
    </div>
  );
}

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const shiftBack = (due: string) => { const d = new Date(`${due}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - 340); return d.toISOString().slice(0, 10); };

type Line = { key: string; on: string; kind: string; title: string; note: string | null };
function buildTimeline(b: Breeding, recs: BreedingRecord[]): Line[] {
  const out: Line[] = [];
  const logged = new Set(recs.filter((r) => r.kind === "breeding").map((r) => r.occurred_on));
  for (const d of b.bred_dates) if (!logged.has(d)) out.push({ key: `bred-${d}`, on: d, kind: "Bred", title: `Bred to ${b.stallion_name ?? "stallion"}`, note: null });
  for (const r of recs) {
    const d = r.details;
    const note = [
      d.vet ? `Vet: ${String(d.vet)}` : null,
      n(d.motility_pct) != null ? `${d.motility_pct}% motile` : null,
      n(d.arrival_temp_f) != null ? `${d.arrival_temp_f} °F on arrival` : null,
      n(d.doses) != null ? `${d.doses} dose${d.doses === 1 ? "" : "s"}` : null,
      d.carrier ? String(d.carrier) : null,
      n(d.payment_cents) != null ? money(Number(d.payment_cents)) : null,
      n(d.igg_mg_dl) != null ? `IgG ${d.igg_mg_dl} mg/dL` : null,
      n(d.weight_lb) != null ? `${d.weight_lb} lb` : null,
      n(d.height_hands) != null ? `${d.height_hands} hands` : null,
      n(d.follicle_mm) != null ? `${d.follicle_mm} mm follicle` : null,
      d.findings ? String(d.findings) : null,
    ].filter(Boolean).join(" · ") || null;
    out.push({ key: r.id, on: r.occurred_on, kind: KIND_WORDS[r.kind] ?? "Record", title: r.title ?? KIND_WORDS[r.kind] ?? r.kind, note });
  }
  if (b.foaled_on && !recs.some((r) => r.kind === "foaling")) out.push({ key: "foaled", on: b.foaled_on, kind: "Foaling", title: b.status === "lost" ? "Foal lost" : "Foaled", note: null });
  return out.sort((a, c) => c.on.localeCompare(a.on));
}
