import { shortDate } from "@/lib/care-dates";
import { Field, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { MoreBox } from "@core/ui/more-box";
import { SureForm } from "@core/ui/sure-form";
import { removeCrewRow } from "../actions/remove";
import { saveCredit } from "../actions/save-credit";
import { CREDIT, FIELD, wordOf } from "../config/limits";
import { lessonsLeft } from "../domain/lessons";
import type { Credit } from "../services/rows";
import { Options, Part } from "./bits";

const lessonsWords = (n: number) => `${n} ${n === 1 ? "lesson" : "lessons"}`;
/** Lessons a worker earned by working, and the ones they took. */
export function CreditsPart({ crew, list, today, shown }: { crew: string; list: Credit[]; today: string; shown: number }) {
  return (
    <Part id="lessons" title="Lessons">
      <p><span className="text-[22px] font-semibold">{lessonsWords(lessonsLeft(list))}</span> left to take.</p>
      <MoreBox title="Add lessons">
        <ActionForm action={saveCredit} submit="Save" hidden={{ crew_id: crew }}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="What happened" htmlFor="l-kind"><Select id="l-kind" name="kind"><Options list={CREDIT} /></Select></Field>
            <Field label="How many lessons" htmlFor="l-many"><TextInput id="l-many" name="lessons" inputMode="decimal" required defaultValue="1" /></Field>
            <Field label="Day" htmlFor="l-day"><TextInput id="l-day" type="date" name="on_day" required defaultValue={today} /></Field>
          </div>
          <Field label="Note" htmlFor="l-note"><TextInput id="l-note" name="note" maxLength={FIELD.why} /></Field>
        </ActionForm>
      </MoreBox>
      {list.length > 0 && <MoreBox title="Every lesson" count={list.length}>
        <ul className="grid gap-2">{list.slice(0, shown).map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
            <span className="min-w-0">{shortDate(c.on_day, today)}: {lessonsWords(Number(c.lessons))}, {wordOf(CREDIT, c.kind)?.toLowerCase()}{c.note && <span className="block text-muted long-text" data-no-translate>{c.note}</span>}</span>
            <SureForm action={removeCrewRow} hidden={{ id: c.id, what: "credit" }} label="Remove" sure="Tap again to remove" />
          </li>))}</ul>
      </MoreBox>}
    </Part>
  );
}
