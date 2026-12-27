import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { box } from "@core/forms/show";
import { savePaperKind } from "../actions/save-paper-kind";
import { savePayRule } from "../actions/save-pay-rule";
import { FEDERAL, FIELD, PAPER_WHO, STATES, WORK_KIND_SHORT } from "../config/limits";
import type { KindRow, RuleRow } from "../services/load-rules";
import { Options, Tick } from "./bits";

const Reason = ({ at }: { at: string }) => <Field label="Reason (saved in the audit log)" htmlFor={`why-${at}`}><TextArea id={`why-${at}`} name="reason" required maxLength={FIELD.answer} /></Field>;
const TIMES = "1.5", TWICE = "2";
export function PayRuleForm({ r }: { r?: RuleRow }) {
  const at = r?.id ?? "rule";
  return (
    <ActionForm action={savePayRule} submit="Save rule" hidden={r ? { id: r.id } : {}} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="State" htmlFor={`state-${at}`}><Select id={`state-${at}`} name="state" required defaultValue={box(r?.state)}><option value="">Pick a state</option><option value={FEDERAL}>Federal</option><Options list={STATES} /></Select></Field>
        <Field label="Kind of work" htmlFor={`kind-${at}`}><Select id={`kind-${at}`} name="work_kind" defaultValue={r?.work_kind ?? "farm"}><Options list={WORK_KIND_SHORT} /></Select></Field>
        <Field label="Starts on" htmlFor={`from-${at}`}><TextInput id={`from-${at}`} type="date" name="starts_on" required defaultValue={box(r?.starts_on)} /></Field>
        <Field label="Overtime after hours in a week" htmlFor={`week-${at}`} hint="Empty when there is none."><TextInput id={`week-${at}`} name="week_after" inputMode="decimal" defaultValue={box(r?.week_after)} aria-describedby={`week-${at}-hint`} /></Field>
        <Field label="Overtime after hours in a day" htmlFor={`day-${at}`}><TextInput id={`day-${at}`} name="day_after" inputMode="decimal" defaultValue={box(r?.day_after)} /></Field>
        <Field label="Double pay after hours in a day" htmlFor={`double-${at}`}><TextInput id={`double-${at}`} name="double_after" inputMode="decimal" defaultValue={box(r?.double_after)} /></Field>
        <Field label="Overtime is this many times the pay" htmlFor={`times-${at}`}><TextInput id={`times-${at}`} name="times" inputMode="decimal" required defaultValue={box(r?.times ?? TIMES)} /></Field>
        <Field label="Double is this many times the pay" htmlFor={`twice-${at}`}><TextInput id={`twice-${at}`} name="double_times" inputMode="decimal" required defaultValue={box(r?.double_times ?? TWICE)} /></Field>
        <Field label="Where the rule comes from" htmlFor={`name-${at}`}><TextInput id={`name-${at}`} name="source_name" required defaultValue={box(r?.source_name)} /></Field>
        <Field label="Link to it" htmlFor={`url-${at}`}><TextInput id={`url-${at}`} name="source_url" type="url" required defaultValue={box(r?.source_url)} /></Field>
        <Field label="Day you checked it there" htmlFor={`seen-${at}`}><TextInput id={`seen-${at}`} type="date" name="checked_on" defaultValue={box(r?.checked_on)} /></Field>
        <Field label="Note" htmlFor={`note-${at}`}><TextInput id={`note-${at}`} name="note" maxLength={FIELD.answer} defaultValue={box(r?.note)} /></Field>
      </div>
      <Tick name="seventh_day" label="Extra pay on the seventh day in a row" on={r?.seventh_day} />
      <Tick name="active" label="On" on={r?.active ?? true} />
      <Reason at={at} />
    </ActionForm>
  );
}
export function PaperKindForm({ k }: { k?: KindRow }) {
  const at = k?.id ?? "paper";
  return (
    <ActionForm action={savePaperKind} submit="Save paper" hidden={k ? { id: k.id } : {}} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name of the paper" htmlFor={`label-${at}`}><TextInput id={`label-${at}`} name="label" required maxLength={FIELD.name} defaultValue={box(k?.label)} /></Field>
        <Field label="Who needs it" htmlFor={`who-${at}`}><Select id={`who-${at}`} name="who" defaultValue={k?.who ?? "everyone"}><Options list={PAPER_WHO} /></Select></Field>
        <Field label="How long to keep it" htmlFor={`keep-${at}`}><TextInput id={`keep-${at}`} name="keep_words" maxLength={FIELD.name} defaultValue={box(k?.keep_words)} /></Field>
        <Field label="Link to the official page" htmlFor={`link-${at}`}><TextInput id={`link-${at}`} name="source_url" type="url" defaultValue={box(k?.source_url)} /></Field>
        <Field label="Order in the list" htmlFor={`order-${at}`}><TextInput id={`order-${at}`} name="sort_order" inputMode="numeric" defaultValue={box(k?.sort_order)} /></Field>
      </div>
      <Field label="Help under it" htmlFor={`help-${at}`}><TextArea id={`help-${at}`} name="help" maxLength={FIELD.help} defaultValue={box(k?.help)} /></Field>
      <Tick name="active" label="On" on={k?.active ?? true} />
      <Reason at={at} />
    </ActionForm>
  );
}
