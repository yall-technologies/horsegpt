"use client";
import { useRouter } from "next/navigation";
import { useActionState, useId, useMemo, useState } from "react";
import { savePatternAction, type LearnResult } from "@/app/(app)/learn/actions";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { ARENAS, GAITS, markerNames, pathPoints, type ArenaKind, type Gait, type Step } from "@/lib/learn/arena";
import { ArenaSvg } from "./arena-svg";

export type PatternDraft = { id?: string; title: string; arena: ArenaKind; discipline: string | null; notes: string | null; steps: Step[]; shared: boolean };

// Build a pattern: pick the arena, then add steps (where, gait, what to do). The path draws as you go.
export function PatternBuilder({ draft }: { draft?: PatternDraft }) {
  const router = useRouter();
  const id = useId();
  const [arena, setArena] = useState<ArenaKind>(draft?.arena ?? "dressage-20x40");
  const [steps, setSteps] = useState<Step[]>(draft?.steps.length ? draft.steps : [{ at: arena === "western" ? "start" : "A", gait: "walk", movement: "" }]);
  const names = markerNames(arena);
  const points = useMemo(() => pathPoints(arena, steps.filter((s) => names.includes(s.at))), [arena, steps, names]);
  const [result, action, pending] = useActionState<LearnResult, FormData>(async (prev, fd) => {
    let r: LearnResult;
    try { r = await savePatternAction(prev, fd); } catch { r = { ok: false, message: "No signal, or the server didn't answer. Nothing was saved." }; }
    if (r?.ok && r.id) router.push(`/learn/patterns/${r.id}`);
    return r;
  }, null);

  const set = (i: number, patch: Partial<Step>) => setSteps((s) => s.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const move = (i: number, by: number) => setSteps((s) => {
    const j = i + by;
    if (j < 0 || j >= s.length) return s;
    const c = [...s];
    [c[i], c[j]] = [c[j], c[i]];
    return c;
  });
  function changeArena(k: ArenaKind) {
    setArena(k);
    const ok = markerNames(k);
    setSteps((s) => s.map((x) => (ok.includes(x.at) ? x : { ...x, at: ok[0] })));
  }

  return (
    <form action={action} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid content-start gap-4">
        {draft?.id && <input type="hidden" name="id" value={draft.id} />}
        <input type="hidden" name="steps" value={JSON.stringify(steps)} />
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name" htmlFor={`${id}-title`}>
            <TextInput id={`${id}-title`} name="title" required minLength={2} maxLength={120} defaultValue={draft?.title} placeholder="For example: My walk-trot practice" />
          </Field>
          <Field label="Arena" htmlFor={`${id}-arena`}>
            <Select id={`${id}-arena`} name="arena" value={arena} onChange={(e) => changeArena(e.target.value as ArenaKind)}>
              {ARENAS.map((a) => <option key={a.kind} value={a.kind}>{a.label}</option>)}
            </Select>
          </Field>
        </div>
        <fieldset className="grid gap-3">
          <legend className="mb-2 font-semibold">Steps, in order</legend>
          <ol className="grid gap-3">
            {steps.map((s, i) => (
              <li key={i} className="grid gap-2 rounded-[14px] border border-line bg-card p-3">
                <div className="flex items-center gap-2">
                  <span className="font-bold">Step {i + 1}</span>
                  <span className="flex-1" />
                  <Button type="button" variant="ghost" size="icon" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move step ${i + 1} up`}><Icon name="chevronDown" className="rotate-180" /></Button>
                  <Button type="button" variant="ghost" size="icon" onClick={() => move(i, 1)} disabled={i === steps.length - 1} aria-label={`Move step ${i + 1} down`}><Icon name="chevronDown" /></Button>
                  <Button type="button" variant="ghost" size="icon" onClick={() => setSteps((x) => x.filter((_, k) => k !== i))} disabled={steps.length === 1} aria-label={`Remove step ${i + 1}`}><Icon name="trash" /></Button>
                </div>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-[120px_140px_1fr]">
                  <label className="grid gap-1 text-[14px] font-semibold">{arena === "western" ? "Cone" : "Letter"}
                    <select className="input min-h-12" value={s.at} onChange={(e) => set(i, { at: e.target.value })}>
                      {names.map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1 text-[14px] font-semibold">Gait
                    <select className="input min-h-12 capitalize" value={s.gait} onChange={(e) => set(i, { gait: e.target.value as Gait })}>
                      {GAITS.map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </label>
                  <label className="col-span-2 grid gap-1 text-[14px] font-semibold md:col-span-1">What to do
                    <input className="input min-h-12" value={s.movement} maxLength={200} onChange={(e) => set(i, { movement: e.target.value })} placeholder="For example: Circle right 20 meters" />
                  </label>
                </div>
              </li>
            ))}
          </ol>
          <Button type="button" icon="plus" onClick={() => setSteps((x) => [...x, { at: names[Math.min(x.length, names.length - 1)], gait: x.at(-1)?.gait ?? "walk", movement: "" }])}
            disabled={steps.length >= 60} className="justify-self-start">Add a step</Button>
        </fieldset>
        <Field label="Notes (optional)" htmlFor={`${id}-notes`}>
          <TextArea id={`${id}-notes`} name="notes" maxLength={2000} defaultValue={draft?.notes ?? ""} />
        </Field>
        <label className="inline-flex min-h-11 items-center gap-2 font-semibold">
          <input type="checkbox" name="shared" defaultChecked={draft?.shared} className="h-5 w-5 accent-[var(--color-teal)]" />
          Share with other members
        </label>
        <input type="hidden" name="discipline" value={arena === "western" ? "Western" : "Dressage"} />
        <FormNote result={result} />
        <Button type="submit" variant="primary" disabled={pending} aria-busy={pending} className="justify-self-start">{pending ? "Saving…" : "Save pattern"}</Button>
      </div>
      <aside className="order-first rounded-[16px] border border-line bg-card p-3 lg:order-none lg:sticky lg:top-4 lg:self-start">
        <ArenaSvg kind={arena} points={points} title="Preview of the path" className="mx-auto max-h-[50dvh] w-full lg:max-h-[75dvh]" />
      </aside>
    </form>
  );
}
