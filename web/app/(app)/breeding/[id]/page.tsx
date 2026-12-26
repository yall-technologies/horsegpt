import type { Metadata } from "next";
import Link from "next/link";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { BookingStatus, canChange, linkedChildren, mySide } from "@features/breeding-stallions/server";
import { breedingRules } from "@/lib/breeding/settings";
import {
  ageMonths, averageCycle, bredDayFor, checkPlan, countdown, dayDiff, dueFrom, lastBred, nextCheck,
} from "@/lib/breeding/dates";
import {
  getBreeding, horseLabel, isMareLike, listBreedingContracts, listBreedingRecords, methodLabel, myHorses, recordsFor,
} from "@/lib/data/breeding";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { ActionForm } from "@/components/breeding/action-form";
import { Section, StatusBadge } from "@/components/breeding/bits";
import { statusAction } from "../actions-ops";
import { AddSection } from "./_parts/add-section";
import { CheckPlan } from "./_parts/check-plan";
import { FoalSection } from "./_parts/foal-section";
import { MoreSection } from "./_parts/more-section";
import { PartyLinks } from "./_parts/party-links";
import { StatusCard } from "./_parts/status-card";
import { buildTimeline } from "./_parts/timeline-lib";
import { TimelineSection } from "./_parts/timeline-section";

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
    // Someone on a side who can't open the row still reaches its contract and papers.
    if (r.state === "ok" && await mySide(id)) return <PartyLinks id={id} />;
    return <EmptyState className="mx-auto mt-4 max-w-[900px]" icon="heart" title={r.state === "missing" ? "Breeding records aren't switched on yet" : "No breeding here"}
      body="It may have been removed, or it belongs to someone else." action={{ label: "Back to breeding", href: "/breeding" }} />;
  }
  const b = r.row;
  const [horses, recs, contracts, rules, side, keeps, children] = await Promise.all([
    myHorses(),
    listBreedingRecords([b.mare_animal_id, b.foal_animal_id, b.stallion_animal_id, b.recipient_animal_id]),
    listBreedingContracts(),
    breedingRules(),
    mySide(b.id),
    canChange(b),
    linkedChildren(),
  ]);
  const mine = recordsFor(recs.rows, b.id);
  const heats = b.mare_animal_id ? recs.rows.filter((x) => x.kind === "heat_cycle" && x.animal_id === b.mare_animal_id) : [];
  const own = averageCycle(heats.map((h) => h.occurred_on));
  const cycle = own ?? rules.cycleDays;
  const lb = lastBred(b.bred_dates);
  const live = b.status === "bred" || b.status === "in_foal";
  const due = lb ? { ...dueFrom(lb, rules), ...(b.due_on ? { due: b.due_on } : {}) } : null;
  const count = live && lb ? countdown(b.due_on ? bredDayFor(b.due_on, rules) : lb, today, rules) : null;
  const checks = mine.filter((x) => x.kind === "pregnancy_check" || x.kind === "ultrasound");
  const doneDays = lb ? checks.map((c) => dayDiff(lb, c.occurred_on)) : [];
  const plan = lb ? checkPlan(lb, rules) : [];
  const nextPlanned = live && lb ? nextCheck(lb, doneDays, today, rules) : null;
  const isMare = horses.rows.some((h) => h.id === b.mare_animal_id || (b.recipient_animal_id && h.id === b.recipient_animal_id));
  const mareName = b.mare_name ?? "Mare";
  const title = `${mareName} × ${b.stallion_name ?? "stallion"}`;
  const foalRecs = mine.filter((x) => x.kind === "foal_check" || x.kind === "foal_registration");
  const growth = b.foaled_on ? foalRecs.filter((x) => typeof x.details.weight_lb === "number").map((x) => ({ months: ageMonths(b.foaled_on!, x.occurred_on), lb: Number(x.details.weight_lb), on: x.occurred_on }))
    .sort((a, c) => a.months - c.months) : [];
  const timeline = buildTimeline(b, mine);
  const recipients = horses.rows.filter((h) => isMareLike(h) && h.id !== b.mare_animal_id);
  // Horses of mine young enough to be this foal and not a parent.
  const foalYear = Number((b.foaled_on ?? today).slice(0, 4));
  const foals = horses.rows.filter((h) => h.id !== b.mare_animal_id && h.id !== b.stallion_animal_id && h.foal_year === foalYear).map((h) => ({ id: h.id, label: horseLabel(h) }));
  const semen = mine.filter((x) => x.kind === "semen_order" || x.kind === "semen_shipment");
  const payments = mine.filter((x) => x.kind === "stallion_booking" && typeof x.details.payment_cents === "number");
  const hidden = { breeding: b.id };

  return (
    <div className="mx-auto grid max-w-[900px] gap-6">
      <p><Link href="/breeding" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Breeding</Link></p>
      <PageHeader title={title} sub={<span className="inline-flex flex-wrap items-center gap-2"><StatusBadge status={b.status} asked={b.booking_state} /><span>{methodLabel(b.method)} · {b.season_year} season{b.recipient_name ? ` · carried by ${b.recipient_name}` : ""}</span></span>} />
      {sp.new && <p role="status" className="-mt-3 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2">Tracking started.{lb ? " The first check is on your calendar." : " Add the breeding date once she's bred."}{sp.w4 ? " The fee and recipient mare will save once that part is switched on." : ""}</p>}
      {sp.new && keeps && b.status !== "cancelled" && b.status !== "foaled" && (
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

      <BookingStatus b={b} today={today} side={side} parent={side === "mare" && children.people.includes(b.created_by)} />

      {!keeps && <p className="text-muted">You can read this breeding. Whoever keeps the mare or the stallion logs her checks and dates.</p>}

      {keeps && <StatusCard b={b} today={today} count={count} due={due} nextPlanned={nextPlanned} isMare={isMare} hidden={hidden} heats={heats} cycle={cycle} />}

      {lb && live && <CheckPlan plan={plan} doneDays={doneDays} today={today} />}

      <TimelineSection timeline={timeline} />

      {keeps && <AddSection b={b} today={today} isMare={isMare} live={live} hidden={hidden} heats={heats} own={own} cycle={cycle} count={count} rules={rules} foals={foals} />}

      {keeps && b.status === "foaled" && b.foaled_on && <FoalSection foaledOn={b.foaled_on} today={today} rules={rules} foalRecs={foalRecs} growth={growth} hidden={hidden} tie={b.foal_animal_id ? null : { breedingId: b.id, foals }} />}

      {keeps && <MoreSection b={b} hidden={hidden} today={today} mareName={mareName} semen={semen} payments={payments} recipients={recipients} contracts={contracts.rows} side={side} />}
      {b.notes && <Section id="notes-h" title="Notes"><p className="whitespace-pre-line long-text">{b.notes}</p></Section>}
    </div>
  );
}
