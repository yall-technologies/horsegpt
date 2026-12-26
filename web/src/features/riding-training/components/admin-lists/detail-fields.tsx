"use client";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { BADGE_MEASURES, GOAL_APPS, GOAL_SUBJECTS } from "../../domain/list-check";
import { SIMPLE_LISTS } from "../../domain/list-form";
import type { RideList } from "../../domain/ride-lists";

type Props = { list: RideList; detail: Record<string, unknown>; id: string };
const text = (v: unknown) => (Array.isArray(v) ? v.join(", ") : v == null ? "" : String(v));
const options = (o: Record<string, string>) => Object.entries(o).map(([v, label]) => <option key={v} value={v}>{label}</option>);

export function DetailFields({ list, detail, id }: Props) {
  const input = (name: string, label: string, extra?: { decimal?: boolean; hint?: string }) => (
    <Field label={label} htmlFor={`${id}-${name}`} hint={extra?.hint}>
      <TextInput id={`${id}-${name}`} name={name} defaultValue={text(detail[name])} inputMode={extra?.decimal ? "decimal" : undefined} autoComplete="off" />
    </Field>
  );
  const select = (name: string, label: string, o: Record<string, string>, none?: string) => (
    <Field label={label} htmlFor={`${id}-${name}`}>
      <Select id={`${id}-${name}`} name={name} defaultValue={text(detail[name])}>{none && <option value="">{none}</option>}{options(o)}</Select>
    </Field>
  );
  if (!SIMPLE_LISTS.includes(list)) {
    return (
      <Field label="Details (JSON)" htmlFor={`${id}-json`} hint="Checked before it saves. A mistake is named and nothing changes.">
        <TextArea id={`${id}-json`} name="json" rows={8} spellCheck={false} className="font-mono" defaultValue={JSON.stringify(detail, null, 2)} />
      </Field>
    );
  }
  if (list === "badge") return <>{select("measure", "What it counts", BADGE_MEASURES)}{input("at", "Number to reach", { decimal: true })}{input("how", "How to earn it")}</>;
  if (list === "level") return input("at", "Points to reach", { decimal: true });
  if (list === "trail_word") return <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="warn" defaultChecked={detail.warn === true} className="h-5 w-5" />This is a warning</label>;
  if (list === "goal_type") {
    return <>{select("app", "Part of HorseGPT", GOAL_APPS)}{select("subject", "Who it is about", GOAL_SUBJECTS, "Not set")}{input("words", "Matching words", { hint: "Separate with commas." })}</>;
  }
  return (
    <>
      {input("stand", "Standing up to (mph)", { decimal: true })}{input("walk", "Walk up to (mph)", { decimal: true })}
      {input("trot", "Trot up to (mph)", { decimal: true })}{input("canter", "Lope up to (mph)", { decimal: true })}
      {input("words", "Breed words", { hint: "Separate with commas. A horse whose breed has one of these uses this row." })}
    </>
  );
}
