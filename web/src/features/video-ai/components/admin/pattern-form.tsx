import { Field, TextArea, TextInput } from "@/components/care/fields";
import type { StaffPattern } from "../../data/admin-video";
import { savePatternAction } from "../../actions/admin-pattern-save";
import { turnsText } from "./pattern-sizes";
import { ReasonForm } from "./reason-form";
import { Check } from "./parts";

const NEW_ORDER = 100;
const TURNS_HINT = "One turn on each line: feet across, then feet up, from the middle of the timer line. Like 45, 60.";

/** Edits one pattern, or adds one when there is no pattern yet. */
export function PatternForm({ pattern }: { pattern?: StaffPattern }) {
  const id = pattern?.key ?? "new-pattern";
  return (
    <ReasonForm action={savePatternAction} hidden={pattern ? { key: pattern.key } : undefined} done="The pattern is saved." buttons={[{ label: pattern ? "Save" : "Add the pattern" }]}>
      {!pattern && <Field label="Key" htmlFor={`${id}-key`} hint="Small letters, numbers or _. A key already used replaces that pattern."><TextInput id={`${id}-key`} name="key" required maxLength={40} /></Field>}
      <Field label="Name" htmlFor={`${id}-name`}><TextInput id={`${id}-name`} name="name" defaultValue={pattern?.name} required maxLength={60} /></Field>
      <Field label="Word for a turn" htmlFor={`${id}-word`} hint="Like Barrel or Pole."><TextInput id={`${id}-word`} name="turn_word" defaultValue={pattern?.turn_word} required maxLength={30} /></Field>
      <Field label="Order in the list" htmlFor={`${id}-sort`}><TextInput id={`${id}-sort`} name="sort" type="number" step={1} defaultValue={pattern?.sort ?? NEW_ORDER} required /></Field>
      <Check label="Turned on" name="active" defaultChecked={pattern?.active ?? true} />
      {pattern?.sizes.map((s, i) => (
        <fieldset key={s.key} className="grid min-w-0 gap-3 rounded-[12px] border border-line p-3">
          <legend className="px-1 font-semibold">Size: {s.key}</legend>
          <Field label="Size name" htmlFor={`${id}-name-${i}`} hint="Clear the name to take this size off."><TextInput id={`${id}-name-${i}`} name={`name_${i}`} defaultValue={s.name} /></Field>
          <Field label="Turns in feet" htmlFor={`${id}-turns-${i}`} hint={TURNS_HINT}><TextArea id={`${id}-turns-${i}`} name={`turns_${i}`} defaultValue={turnsText(s.turns)} /></Field>
        </fieldset>
      ))}
      <fieldset className="grid min-w-0 gap-3 rounded-[12px] border border-line p-3">
        <legend className="px-1 font-semibold">{pattern ? "Add a size (optional)" : "First size"}</legend>
        <Field label="Size key" htmlFor={`${id}-new-key`}><TextInput id={`${id}-new-key`} name="new_key" maxLength={40} required={!pattern} /></Field>
        <Field label="Size name" htmlFor={`${id}-new-name`}><TextInput id={`${id}-new-name`} name="new_name" required={!pattern} /></Field>
        <Field label="Turns in feet" htmlFor={`${id}-new-turns`} hint={TURNS_HINT}><TextArea id={`${id}-new-turns`} name="new_turns" /></Field>
      </fieldset>
    </ReasonForm>
  );
}
