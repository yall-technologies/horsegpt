import Link from "next/link";
import { longDate, shortDate } from "@/lib/care-dates";
import { dayDiff, foalHeat, nextHeat, type Countdown, type Due, type PlannedCheck } from "@/lib/breeding/dates";
import type { Breeding, BreedingRecord } from "@/lib/data/breeding";
import { Card } from "@core/ui/card";
import { Icon } from "@core/ui/icons";
import { Field, TextInput } from "@/components/care/fields";
import { ActionForm, QuickCheck } from "@/components/breeding/action-form";
import { DueCountdown, daysWords } from "@/components/breeding/bits";
import { addBredDateAction, addCheckAction } from "../../actions";

type Props = {
  b: Breeding; today: string; count: Countdown | null; due: Due | null; nextPlanned: PlannedCheck | null;
  isMare: boolean; hidden: Record<string, string>; heats: BreedingRecord[]; cycle: number;
};

/** The one thing that matters now. */
export function StatusCard({ b, today, count, due, nextPlanned, isMare, hidden, heats, cycle }: Props) {
  return (
    <Card className="grid gap-4">
      {count && due ? (
        <>
          <DueCountdown count={count} due={due} today={today} />
          {(count.phase === "late" || count.phase === "foal_watch" || count.phase === "overdue" || count.phase === "past_range") && isMare && (
            <p className="flex flex-wrap gap-x-5">
              <Link href="/breeding/watch" className="inline-flex min-h-12 items-center gap-2 font-semibold"><Icon name="eye" size={18} />Foal watch: log signs and night checks</Link>
              <Link href={`/breeding/watch/${b.id}`} className="inline-flex min-h-12 items-center gap-2 font-semibold"><Icon name="bell" size={18} />Watch team and alarm</Link>
            </p>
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
          <p className="text-[19px] font-bold">{b.booking_state && b.booking_state !== "accepted" ? "Not bred yet" : "Booked, not bred yet"}</p>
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
          {b.status === "open" && heats[0] && <p className="text-muted">Next heat likely around {shortDate(nextHeat(heats[0].occurred_on, today, cycle).on, today)}.</p>}
          {b.status === "open" && <p className="text-muted">Bred her again? Add the new date below and the countdown starts over.</p>}
        </div>
      )}
    </Card>
  );
}
