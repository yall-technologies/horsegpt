import { saveWord } from "../actions/staff-actions";
import type { BizTerms } from "../data/terms";
import type { Term, TermList } from "../domain/types";
import { BizForm } from "./biz-form";
import { PickField, TextField } from "./fields";
import { Fold } from "./frame";

const LISTS: readonly (readonly [TermList, string])[] = [["category", "Kinds of business"], ["tag", "What people should know"], ["service", "Services"], ["review_point", "What a review rates"], ["credential", "Licenses and certificates"], ["readiness", "How soon"], ["pay", "Ways to pay"], ["unit", "How it's priced"], ["workbook", "Visit write-ups"]];
const ON = [["live", "On"], ["off", "Off"]] as const;
function WordForm({ list, t }: { list: TermList; t?: Term }) {
  return (
    <BizForm action={saveWord} submit={t ? "Save" : "Add"} hidden={{ list, id: t?.id }} variant="secondary" size="sm" after={t ? "keep" : "clear"}>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label="Word" name="label" required maxLength={60} defaultValue={t?.label} /><TextField label="Order" optional name="sort" inputMode="numeric" defaultValue={t?.sort ?? ""} />
        <TextField label="Only for these kinds" optional name="fits" defaultValue={t?.fits.join(", ")} hint="Like farrier, vet. Empty means every kind." />
        {list === "workbook" && <TextField label="Boxes to fill in" name="fields" defaultValue={t?.fields.join(", ")} hint="With a comma between each." />}
        {t && <PickField label="Show it" name="state" options={ON} defaultValue="live" />}<TextField label="Why" name="reason" required minLength={3} maxLength={300} />
      </div>
    </BizForm>
  );
}
/** The word lists every business page and search uses. Changing one changes it everywhere. */
export function StaffWords({ terms }: { terms: BizTerms }) {
  return (
    <div className="grid gap-2">
      {LISTS.map(([list, title]) => (
        <Fold key={list} title={`${title} (${terms.of(list).length})`}>
          <ul className="grid gap-2">{terms.of(list).map((t) => <li key={t.id}><details><summary className="flex min-h-12 cursor-pointer items-center font-semibold">{t.label}</summary><WordForm list={list} t={t} /></details></li>)}</ul>
          <Fold title={`Add to ${title.toLowerCase()}`}><WordForm list={list} /></Fold>
        </Fold>
      ))}
    </div>
  );
}
