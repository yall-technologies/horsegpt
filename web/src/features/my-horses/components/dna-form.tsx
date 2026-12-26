"use client";
import { useActionState } from "react";
import { fmtDay } from "@/lib/care-dates";
import { Button, ConfirmButton, buttonClass } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { removeDna } from "../actions/remove-dna";
import { saveDna } from "../actions/save-dna";
import { TEXT } from "../config/limits";
import { dnaState, type DnaTest } from "../domain/dna-test";
import type { StoryState } from "../domain/milestone";
import { Said } from "./said";

type Lists = { kinds: string[]; labs: string[] };

function TestForm({ animalId, t, lists, today, shownFirst }: { animalId: string; t?: DnaTest; lists: Lists; today: string; shownFirst: boolean }) {
  const [s, save, saving] = useActionState<StoryState, FormData>(saveDna, null);
  const id = (k: string) => `dna-${k}-${t?.id ?? "new"}`;
  const field = (k: string, label: string, props: React.ComponentProps<"input">) => <div className="field"><label htmlFor={id(k)}>{label}</label><input id={id(k)} name={k} autoComplete="off" className="input min-h-12" {...props} /></div>;
  return (
    <form action={save} onSubmit={keepTyped(save)} className="grid gap-3 p-4">
      <input type="hidden" name="animal" value={animalId} />{t && <input type="hidden" name="id" value={t.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        {field("test", "Test", { list: id("tests"), maxLength: TEXT.dna, defaultValue: t?.test })}{field("lab", "Lab", { list: id("labs"), maxLength: TEXT.dna, defaultValue: t?.lab ?? "" })}
        <datalist id={id("tests")}>{lists.kinds.map((k) => <option key={k} value={k} />)}</datalist><datalist id={id("labs")}>{lists.labs.map((k) => <option key={k} value={k} />)}</datalist>
        {field("sent", "Sample sent", { type: "date", max: today, defaultValue: t?.sent_on ?? "" })}{field("back", "Result came back", { type: "date", max: today, defaultValue: t?.back_on ?? "" })}
      </div>
      {field("result", "Result, as the lab wrote it", { maxLength: TEXT.dnaResult, defaultValue: t?.result ?? "", placeholder: "For example: N/N" })}
      <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="shown" defaultChecked={t ? t.is_shown : shownFirst} className="h-5 w-5 accent-teal" />Show this to everyone who can see the horse</label>
      <Button type="submit" variant="primary" disabled={saving}>{saving ? "Saving…" : t ? "Save changes" : "Save test"}</Button>
      <Said s={s} />
    </form>
  );
}

/** DNA tests on a horse, from sample to result. Editors can add and change them. */
export function DnaTests({ animalId, tests, canEdit, lists, today, shownFirst }: { animalId: string; tests: DnaTest[]; canEdit: boolean; lists: Lists; today: string; shownFirst: boolean }) {
  const [gone, remove, removing] = useActionState<StoryState, FormData>(removeDna, null);
  const form = { animalId, lists, today, shownFirst };
  return (
    <div className="grid gap-3">
      <Said s={gone} />
      {tests.length === 0 && <p className="text-muted">No DNA tests here yet.</p>}
      <ul className="grid gap-3" data-testid="dna-tests">
        {tests.map((t) => (
          <li key={t.id} className="rounded-[16px] border border-line bg-card">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0"><p className="font-semibold long-text">{t.test}{t.result && `: ${t.result}`}</p>
                <p className="text-[15px] text-muted">{[dnaState(t), t.lab, t.back_on ? `back ${fmtDay(t.back_on)}` : t.sent_on && `sent ${fmtDay(t.sent_on)}`, canEdit && (t.is_shown ? "shown to others" : "only your horse's people see it")].filter(Boolean).join(" · ")}</p></div>
              {canEdit && <form action={remove}><input type="hidden" name="id" value={t.id} /><ConfirmButton className={buttonClass("secondary")} label="Remove" confirmLabel="Tap again to remove" aria={`Remove ${t.test}`} disabled={removing} /></form>}
            </div>
            {canEdit && <details className="border-t border-line"><summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold" aria-label={`Change ${t.test}`}>Change</summary><TestForm key={JSON.stringify(t)} t={t} {...form} /></details>}
          </li>
        ))}
      </ul>
      {canEdit && <details className="rounded-[16px] border border-line bg-side" open={tests.length === 0}><summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">Add a DNA test</summary><TestForm key={tests.length} {...form} /></details>}
    </div>
  );
}
