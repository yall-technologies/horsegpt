import { ActionForm } from "@/components/breeding/action-form";
import { Section } from "@/components/breeding/bits";
import { Field, Select, TextArea } from "@/components/care/fields";
import type { StallionDetails } from "@/lib/data/breeding-types";
import { saveStallionRules } from "../actions/stallion-rules";
import { TEXT } from "../config/limits";
import { TAG_RULES, WEEK_DAYS, hourWords } from "../domain/stallion-words";
import { DeskTick } from "./desk-tick";

const HOURS_IN_DAY = 24;

export function DeskRules({ stallion, d }: { stallion: string; d: StallionDetails | null }) {
  return (
    <Section id="rules-h" title="His page and rules" sub="What members read about him, how bookings work and who may tag him.">
      <ActionForm action={saveStallionRules} submit="Save page and rules" hidden={{ stallion }} resetOnSave={false}>
        <Field label="About him" htmlFor="ru-about"><TextArea id="ru-about" name="about" maxLength={TEXT.about} defaultValue={d?.about ?? ""} /></Field>
        <Field label="What a mare needs before she comes" htmlFor="ru-needs"><TextArea id="ru-needs" name="mare_needs" maxLength={TEXT.note} defaultValue={d?.mare_needs ?? ""} /></Field>
        <Field label="Shipping note" htmlFor="ru-ship"><TextArea id="ru-ship" name="shipping_note" maxLength={TEXT.note} defaultValue={d?.shipping_note ?? ""} /></Field>
        <fieldset className="grid gap-1">
          <legend className="mb-1 text-[15px] font-semibold">Collection days</legend>
          <div className="grid gap-x-4 sm:grid-cols-2">
            {WEEK_DAYS.map(([k, label]) => <DeskTick key={k} name="collection_days" value={k} checked={d?.collection_days?.includes(k)}>{label}</DeskTick>)}
          </div>
        </fieldset>
        <Field label="Order semen by" htmlFor="ru-hour"><Select id="ru-hour" name="order_cutoff_hour" defaultValue={d?.order_cutoff_hour ?? ""}>
          <option value="">The usual time</option>{Array.from({ length: HOURS_IN_DAY }, (_, h) => <option key={h} value={h}>{hourWords(h)}</option>)}</Select></Field>
        <DeskTick name="instant_booking" checked={d?.instant_booking}>Book requests right away while the season has places</DeskTick>
        <DeskTick name="needs_contract" checked={d?.needs_contract}>A signed contract is needed for each booking</DeskTick>
        <fieldset className="grid gap-1">
          <legend className="mb-1 text-[15px] font-semibold">Offspring page tags</legend>
          {TAG_RULES.map(([k, label]) => (
            <label key={k} className="flex min-h-12 items-center gap-3">
              <input type="radio" name="offspring_tag_rule" value={k} defaultChecked={(d?.offspring_tag_rule ?? "anyone") === k} className="h-5 w-5 shrink-0 accent-[var(--color-teal)]" />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
      </ActionForm>
    </Section>
  );
}
