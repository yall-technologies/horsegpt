import type { Metadata } from "next";
import Link from "next/link";
import { CogginsNote } from "@/components/care/coggins-note";
import { longDate, shortDate, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import {
  ageMonths, checkPlan, countdown, dayDiff, dueFrom, foalHeat, foalMilestones, growthWords, iggFlag, lastBred, nextHeat,
  typicalWeight,
} from "@/lib/breeding/dates";
import {
  getBreeding, isMareLike, listBreedingContracts, listBreedingRecords, methodLabel, myHorses, recordsFor,
} from "@/lib/data/breeding";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm, QuickCheck } from "@/components/breeding/action-form";
import { Disclosure, DueCountdown, GuidanceNote, Section, StatusBadge, daysWords } from "@/components/breeding/bits";
import { GrowthChart } from "@/components/breeding/growth-chart";
import { addBredDateAction, addCheckAction, addHeatAction } from "../actions";
import { addFoalMilestoneAction, recordFoalingAction } from "../actions-foal";
import { statusAction } from "../actions-ops";
import { MoreSection } from "./_parts/more-section";
import { buildTimeline, shiftBack } from "./_parts/timeline-lib";

import { need } from "@core/data/need";
export const metadata: Metadata = { title: "Breeding timeline" };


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
      {isMare && b.mare_animal_id && b.status === "booked" && (
        <CogginsNote horses={[{ id: b.mare_animal_id, name: mareName }]} why="Most breeding farms want a current negative Coggins before a mare comes in." />
      )}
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

      <MoreSection b={b} hidden={hidden} today={today} mareName={mareName} semen={semen} payments={payments} recipients={recipients} contracts={contracts.rows} />
      {b.notes && <Section id="notes-h" title="Notes"><p className="whitespace-pre-line long-text">{b.notes}</p></Section>}
    </div>
  );
}
