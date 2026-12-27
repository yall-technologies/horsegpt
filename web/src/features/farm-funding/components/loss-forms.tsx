"use client";
import { useId } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui/button";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Sheet } from "@/components/care/sheet";
import { HorseOptions } from "@/components/horses/horse-options";
import { useSubmit } from "@/components/health/use-submit";
import { Note } from "@/components/riding/dialog";
import { boxAmount, SaveForm, type HorseChoice } from "@features/money";
import { lossSaveAction } from "../actions/loss-save-action";
import { photoAddAction } from "../actions/photo-add-action";
import { BOXES } from "../config/limits";
import type { Choice } from "../domain/choices";
import type { Loss } from "../domain/loss";
import { sendFiles } from "../services/send-files";

export type LossChoices = { kinds: Choice[]; causes: Choice[]; horses: HorseChoice[]; horsesLost: boolean; programs: { id: string; name: string }[] };
const Options = ({ list }: { list: readonly Choice[] }) => <>{list.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</>;
/** A saved pick that Admin has since taken off the list stays pickable on its own loss. */
const withOwn = (list: Choice[], key: string | undefined) => (key && !list.some((c) => c.key === key) ? [...list, { key, name: key }] : list);

export function LossSheet({ barnId, loss, today, choices }: { barnId: string | null; loss?: Loss; today: string; choices: LossChoices }) {
  const id = useId(), title = loss ? "Change this loss" : "Log a loss";
  return (
    <Sheet label={title} title={title} icon={loss ? "pencil" : "plus"} variant={loss ? "secondary" : "primary"}>
      <SaveForm action={lossSaveAction} name={title} label={loss ? "Save changes" : "Log loss"}>
        {loss ? <input type="hidden" name="id" value={loss.id} /> : barnId && <input type="hidden" name="barn" value={barnId} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="What kind" htmlFor={`${id}-kind`}><Select id={`${id}-kind`} name="kind" defaultValue={loss?.kind}><Options list={withOwn(choices.kinds, loss?.kind)} /></Select></Field>
          <Field label="What caused it" htmlFor={`${id}-cause`}><Select id={`${id}-cause`} name="cause" defaultValue={loss?.cause}><Options list={withOwn(choices.causes, loss?.cause)} /></Select></Field>
          <Field label="Day it happened" htmlFor={`${id}-day`}><TextInput id={`${id}-day`} name="day" type="date" required max={today} defaultValue={loss?.day ?? today} /></Field>
          <Field label="Last day, if it went on" htmlFor={`${id}-until`}><TextInput id={`${id}-until`} name="until" type="date" defaultValue={loss?.until ?? ""} /></Field>
        </div>
        <Field label="What was lost" htmlFor={`${id}-what`}><TextArea id={`${id}-what`} name="what" required maxLength={BOXES.what} defaultValue={loss?.what ?? ""} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Horse" htmlFor={`${id}-horse`} hint={choices.horsesLost && "Your horses didn’t load. Reload the page to try again."}><Select id={`${id}-horse`} name="horse" defaultValue={loss?.horseId ?? ""} aria-describedby={choices.horsesLost ? `${id}-horse-hint` : undefined}><option value="">No single horse</option><HorseOptions horses={choices.horses} /></Select></Field>
          <Field label="How many" htmlFor={`${id}-many`}><TextInput id={`${id}-many`} name="how_many" inputMode="numeric" autoComplete="off" defaultValue={loss?.howMany ?? ""} /></Field>
          <Field label="Weight of each (lb)" htmlFor={`${id}-weight`}><TextInput id={`${id}-weight`} name="weight" inputMode="numeric" autoComplete="off" defaultValue={loss?.weightLb ?? ""} /></Field>
          <Field label="What it was worth ($)" htmlFor={`${id}-worth`}><TextInput id={`${id}-worth`} name="worth" inputMode="decimal" autoComplete="off" defaultValue={boxAmount(loss?.worthCents)} /></Field>
          <Field label="Where" htmlFor={`${id}-place`}><TextInput id={`${id}-place`} name="place" maxLength={BOXES.paper} defaultValue={loss?.place ?? ""} /></Field>
          <Field label="Who saw it" htmlFor={`${id}-witness`} hint="Someone outside your family, if you can."><TextInput id={`${id}-witness`} name="witness" maxLength={BOXES.paper} defaultValue={loss?.witness ?? ""} aria-describedby={`${id}-witness-hint`} /></Field>
          <Field label="Program you may report it to" htmlFor={`${id}-program`}><Select id={`${id}-program`} name="program" defaultValue={loss?.programId ?? ""}><option value="">Not picked yet</option>{choices.programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
          <Field label="Day you told the office" htmlFor={`${id}-told`}><TextInput id={`${id}-told`} name="told" type="date" defaultValue={loss?.toldOn ?? ""} /></Field>
        </div>
        <Field label="Notes, not in the packet" htmlFor={`${id}-notes`}><TextArea id={`${id}-notes`} name="notes" maxLength={BOXES.notes} defaultValue={loss?.notes ?? ""} /></Field>
      </SaveForm>
    </Sheet>
  );
}

/** Photos and papers that prove a loss. They go to private storage with the place a photo was taken removed. */
export function PhotoAdd({ lossId }: { lossId: string }) {
  const id = useId(), router = useRouter();
  const { result, pending, onSubmit } = useSubmit(async (f) => (await sendFiles(f)) ?? photoAddAction(f), () => router.refresh());
  return (
    <form onSubmit={onSubmit} aria-label="Add photos" className="grid gap-4">
      <input type="hidden" name="id" value={lossId} />
      <Field label="Photos or papers" htmlFor={id} hint="Up to 8 at a time. Where a photo was taken is removed from it, so write the place in the loss."><input id={id} name="files" type="file" multiple required accept="image/*,application/pdf" aria-describedby={`${id}-hint`} className="input min-h-14 py-3" /></Field>
      <div><Button type="submit" variant="secondary" disabled={pending}>{pending ? "Saving..." : "Add photos"}</Button></div>
      <Note r={result} />
    </form>
  );
}
