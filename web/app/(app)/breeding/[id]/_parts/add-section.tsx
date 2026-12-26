import { shortDate } from "@/lib/care-dates";
import { firstHours, type BreedingRules, type Countdown } from "@/lib/breeding/dates";
import type { Breeding, BreedingRecord } from "@/lib/data/breeding";
import { need } from "@core/data/need";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/breeding/action-form";
import { Disclosure, GuidanceNote, Section } from "@/components/breeding/bits";
import { addBredDateAction, addCheckAction, addHeatAction } from "../../actions";
import { recordFoalingAction } from "../../actions-foal";

type Props = {
  b: Breeding; today: string; isMare: boolean; live: boolean; hidden: Record<string, string>; heats: BreedingRecord[];
  own: number | null; cycle: number; count: Countdown | null; rules: BreedingRules;
};

export function AddSection({ b, today, isMare, live, hidden, heats, own, cycle, count, rules }: Props) {
  return (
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
              {heats.length > 0 && <p className="text-[15px] text-muted">Last heat {shortDate(need(heats[0], "heats[0]").occurred_on, today)}. {own ? `Her own cycle runs about ${own} days.` : `Cycles run about ${cycle} days.`}</p>}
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
              <GuidanceNote>{firstHours(rules)} Call your vet if any is late.</GuidanceNote>
            </ActionForm>
          </Disclosure>
        )}
      </div>
    </Section>
  );
}
