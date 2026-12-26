"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { saveMilestone } from "../actions/save-milestone";
import { TEXT } from "../config/limits";
import type { Milestone, StoryState } from "../domain/milestone";
import { Said } from "./said";

type Props = { animalId: string; kinds: string[]; today: string; milestone?: Milestone };

// Add a milestone, or change one that's there.
export function MilestoneForm({ animalId, kinds, today, milestone: m }: Props) {
  const [s, save, saving] = useActionState<StoryState, FormData>(saveMilestone, null);
  const id = (box: string) => `${box}-${m?.id ?? "new"}`;
  const picks = m && !kinds.includes(m.kind) ? [m.kind, ...kinds] : kinds;
  return (
    <form action={save} onSubmit={keepTyped(save)} className="grid gap-3 p-4 pt-1 sm:grid-cols-2">
      <input type="hidden" name="animal" value={animalId} />
      {m && <input type="hidden" name="id" value={m.id} />}
      <div className="field sm:col-span-2"><label htmlFor={id("title")}>What happened</label><input id={id("title")} name="title" defaultValue={m?.title} maxLength={TEXT.title} className="input min-h-12" autoComplete="off" /></div>
      <div className="field"><label htmlFor={id("day")}>Day</label><input id={id("day")} name="day" type="date" max={today} defaultValue={m?.day ?? today} className="input min-h-12" /></div>
      <div className="field"><label htmlFor={id("kind")}>Kind</label>
        <select id={id("kind")} name="kind" defaultValue={m?.kind} className="input min-h-12">{picks.map((k) => <option key={k} value={k}>{k}</option>)}</select></div>
      <div className="field sm:col-span-2"><label htmlFor={id("note")}>More about it <span className="font-normal text-muted">optional</span></label>
        <textarea id={id("note")} name="note" rows={2} defaultValue={m?.note ?? ""} maxLength={TEXT.milestoneNote} className="input" /></div>
      <label className="flex min-h-12 items-center gap-3 sm:col-span-2"><input type="checkbox" name="pinned" defaultChecked={m?.pinned} className="h-5 w-5" />Pin it to the top of the story</label>
      <Button type="submit" variant="primary" disabled={saving} className="max-sm:w-full sm:justify-self-start">{saving ? "Saving…" : m ? "Save milestone" : "Add milestone"}</Button>
      <div className="sm:col-span-2"><Said s={s} /></div>
    </form>
  );
}
