"use client";
import { SureButton } from "@core/ui/confirm-button";
import Link from "next/link";
import { useActionState, useEffect, useId, useOptimistic, useState, useTransition } from "react";
import { deleteUseAction, logUseAction, removeLimitsAction, saveLimitsAction, type ActionResult } from "@/app/(app)/lesson-horses/actions";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Badge, Button, EmptyState, Icon } from "@core/ui";
import { cx } from "@core/ui/cx";
import type { HorseUse, LessonHorse } from "@/lib/data/riding";
import { LEVEL_WORDS, limitsSummary, workload, wouldExceed, type Level, type Limits } from "@/lib/workload";
import { Bar, Dialog, Note } from "./dialog";

type HorseOpt = { id: string; name: string };
type Change = { t: "add"; use: HorseUse } | { t: "remove"; id: string };
const TONE: Record<Level, "neutral" | "ok" | "warn" | "danger"> = { none: "neutral", ok: "ok", near: "warn", at: "danger", over: "danger" };
const KIND_WORD: Record<string, string> = { lesson: "Lesson", ride: "Ride", training: "Training", other: "Other" };

export function LessonBoard({ lessons, uses, horses, today }: { lessons: LessonHorse[]; uses: HorseUse[]; horses: HorseOpt[]; today: string }) {
  const [shown, change] = useOptimistic(uses, (cur: HorseUse[], c: Change) => (c.t === "add" ? [c.use, ...cur] : cur.filter((u) => u.id !== c.id)));
  const [, start] = useTransition();
  const [note, setNote] = useState<ActionResult | null>(null);
  const [logFor, setLogFor] = useState<string | null>(null);
  const [limitsFor, setLimitsFor] = useState<string | "new" | null>(null);
  const name = new Map(horses.map((h) => [h.id, h.name]));
  const tracked = new Set(lessons.map((l) => l.animalId));
  const rows = lessons.map((l) => {
    const mine = shown.filter((u) => u.animalId === l.animalId);
    return { l, mine, w: workload(mine.map((u) => ({ on: u.on, minutes: u.minutes })), l.limits, today) };
  }).sort((a, b) => (name.get(a.l.animalId) ?? "").localeCompare(name.get(b.l.animalId) ?? ""));
  const free = rows.filter((r) => r.w.level === "ok" || r.w.level === "near" || r.w.level === "none").length;

  const log = (u: Omit<HorseUse, "id" | "createdAt">) => start(async () => {
    change({ t: "add", use: { ...u, id: `tmp-${Date.now()}`, createdAt: new Date().toISOString() } });
    const r = await logUseAction({ horse: u.animalId, on: u.on, kind: u.kind, minutes: u.minutes, rider: u.rider, note: u.note });
    setNote(r.ok ? { ok: true, message: `${KIND_WORD[u.kind]} logged for ${name.get(u.animalId) ?? "the horse"}.` } : r);
  });
  const remove = (u: HorseUse) => start(async () => { change({ t: "remove", id: u.id }); setNote(await deleteUseAction(u.id)); });

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" icon="plus" onClick={() => setLimitsFor("new")} disabled={horses.length === 0} className="max-md:w-full">Add a lesson horse</Button>
        {rows.length > 0 && <p className="text-[15px] text-muted">{free} of {rows.length} lesson {rows.length === 1 ? "horse" : "horses"} can still work today</p>}
      </div>
      <Note r={note} />
      {horses.length === 0 ? (
        <EmptyState icon="horse" title="Add a horse first" body="Lesson horses come from your horse list. Add a horse, then set how much it can work." action={{ label: "Add a horse", href: "/horses" }} />
      ) : rows.length === 0 ? (
        <EmptyState icon="gauge" title="No lesson horses yet"
          body="Pick a horse and set how many rides or minutes it can do a day and a week. Log each lesson, and you'll see who is fresh and who has done enough." />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {rows.map(({ l, mine, w }) => {
            const hn = name.get(l.animalId) ?? "A horse no longer on your list";
            const todays = mine.filter((u) => u.on === today);
            const dayMax = l.limits.ridesDay;
            const pct = dayMax ? (w.ridesToday / dayMax) * 100 : l.limits.minutesDay ? (w.minutesToday / l.limits.minutesDay) * 100 : 0;
            const tone = w.level === "over" || w.level === "at" ? "danger" : w.level === "near" ? "warn" : "teal";
            return (
              <li key={l.animalId} className={cx("grid content-start gap-3 rounded-[16px] border bg-card p-4 md:p-5", w.level === "over" ? "border-error" : "border-line")}>
                <div className="flex items-start gap-3">
                  <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border border-dashed border-line text-muted"><Icon name="horse" size={22} /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-[18px] long-text"><Link href={`/care/${l.animalId}`} className="text-ink no-underline hover:underline">{hn}</Link></h2>
                    <p className="text-[15px] text-muted">{limitsSummary(l.limits)}</p>
                  </div>
                  <Badge tone={TONE[w.level]}>{w.level === "over" || w.level === "at" ? <Icon name="alert" size={14} /> : <Icon name="check" size={14} />}{LEVEL_WORDS[w.level]}</Badge>
                </div>
                <div className="grid gap-1.5">
                  <p className="text-[15px]"><span className="num font-semibold">{w.ridesToday}{dayMax ? ` of ${dayMax}` : ""}</span> rides today · <span className="num">{w.minutesToday}</span> min · this week <span className="num">{w.ridesWeek}{l.limits.ridesWeek ? ` of ${l.limits.ridesWeek}` : ""}</span> rides</p>
                  {(dayMax || l.limits.minutesDay) ? <Bar pct={pct} label={`${hn} today`} tone={tone} /> : null}
                </div>
                {w.reasons.length > 0 && (
                  <div role={w.level === "over" || w.level === "at" ? "alert" : undefined}>
                    <ul className={cx("grid gap-1 rounded-[12px] border p-3 text-[15px]", w.level === "near" ? "border-gold-line bg-gold-soft" : "border-[#E7B8B1] bg-error-soft")}>
                      {w.reasons.map((r) => <li key={r} className="flex items-start gap-2"><Icon name="alert" size={18} className="mt-0.5 shrink-0" />{r}</li>)}
                    </ul>
                  </div>
                )}
                {l.note && <p className="text-[15px] text-muted long-text">{l.note}</p>}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant={w.level === "over" || w.level === "at" ? "secondary" : "primary"} icon="plus" onClick={() => setLogFor(l.animalId)}>Log a lesson</Button>
                  <Button size="sm" variant="ghost" icon="pencil" onClick={() => setLimitsFor(l.animalId)}>Limits</Button>
                </div>
                {todays.length > 0 && (
                  <ul aria-label={`${hn}: today`} className="divide-y divide-line rounded-[12px] border border-line">
                    {todays.map((u) => (
                      <li key={u.id} className="flex min-h-12 items-center gap-3 px-3 py-1.5 text-[15px]">
                        <span className="min-w-0 flex-1 long-text">{KIND_WORD[u.kind] ?? u.kind}{u.minutes ? `, ${u.minutes} min` : ""}{u.rider ? ` · ${u.rider}` : ""}</span>
                        {!u.id.startsWith("tmp-") && <SureButton size="sm" variant="ghost" onClick={() => remove(u)} aria-label={`Remove ${KIND_WORD[u.kind] ?? u.kind}${u.rider ? ` with ${u.rider}` : ""}`}>Remove</SureButton>}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={logFor !== null} onClose={() => setLogFor(null)} title={`Log a lesson${logFor ? `: ${name.get(logFor) ?? ""}` : ""}`}>
        {logFor && (() => {
          const l = lessons.find((x) => x.animalId === logFor)!;
          const mine = shown.filter((u) => u.animalId === logFor).map((u) => ({ on: u.on, minutes: u.minutes }));
          return <UseForm today={today} limits={l?.limits ?? null} uses={mine} onLog={(u) => { log({ ...u, animalId: logFor }); setLogFor(null); }} />;
        })()}
      </Dialog>
      <Dialog open={limitsFor !== null} onClose={() => setLimitsFor(null)} title={limitsFor === "new" ? "Add a lesson horse" : `Limits: ${limitsFor ? name.get(limitsFor) ?? "" : ""}`}>
        {limitsFor !== null && (
          <LimitsForm horse={limitsFor === "new" ? null : lessons.find((l) => l.animalId === limitsFor) ?? null}
            choices={horses.filter((h) => !tracked.has(h.id))} onDone={(r) => { setNote(r); setLimitsFor(null); }} />
        )}
      </Dialog>
    </div>
  );
}

function UseForm({ today, limits, uses, onLog }: { today: string; limits: Limits | null; uses: { on: string; minutes: number | null }[];
  onLog: (u: Omit<HorseUse, "id" | "createdAt" | "animalId">) => void }) {
  const id = useId();
  const [on, setOn] = useState(today);
  const [kind, setKind] = useState("lesson");
  const [minutes, setMinutes] = useState("45");
  const [rider, setRider] = useState("");
  const [sure, setSure] = useState(false);
  const mins = minutes ? Math.floor(Number(minutes)) : null;
  const warn = on === today ? wouldExceed(uses, limits, today, mins && mins > 0 ? mins : null) : null;
  return (
    <form className="grid gap-4" onSubmit={(e) => {
      e.preventDefault();
      if (warn && !sure) { setSure(true); return; }
      onLog({ on, kind, minutes: mins && mins > 0 ? mins : null, rider: rider.trim() || null, note: null });
    }}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Day" htmlFor={`${id}-d`}><TextInput id={`${id}-d`} type="date" max={today} value={on} onChange={(e) => setOn(e.target.value)} required /></Field>
        <Field label="Minutes" htmlFor={`${id}-m`}><TextInput id={`${id}-m`} type="number" inputMode="numeric" min={1} max={600} value={minutes} onChange={(e) => { setMinutes(e.target.value); setSure(false); }} /></Field>
      </div>
      <Field label="What" htmlFor={`${id}-k`}>
        <Select id={`${id}-k`} value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="lesson">Lesson</option><option value="ride">Ride</option><option value="training">Training</option><option value="other">Other</option>
        </Select>
      </Field>
      <Field label="Rider or class (optional)" htmlFor={`${id}-r`} hint="A first name or class name is enough, for example: Beginner group"><TextInput id={`${id}-r`} maxLength={80} value={rider} onChange={(e) => setRider(e.target.value)} /></Field>
      {warn && (
        <p role="alert" className="flex items-start gap-2 rounded-[12px] border border-[#E7B8B1] bg-error-soft p-3">
          <Icon name="alert" className="mt-0.5 shrink-0 text-error" /><span><b>This puts the horse over its limit.</b> {warn.replace("Over the limit: ", "After this ride: ")}.{sure ? " Tap again to log it anyway." : ""}</span>
        </p>
      )}
      <Button type="submit" variant={warn ? "danger" : "primary"}>{warn ? (sure ? "Log anyway" : "Log it") : "Log it"}</Button>
    </form>
  );
}

function LimitsForm({ horse, choices, onDone }: { horse: LessonHorse | null; choices: HorseOpt[]; onDone: (r: ActionResult) => void }) {
  const id = useId();
  const [r, action, pending] = useActionState(saveLimitsAction, null);
  const [armed, setArmed] = useState(false);
  const [removing, startRemove] = useTransition();
  useEffect(() => { if (r?.ok) onDone(r); }, [r, onDone]);
  const l = horse?.limits;
  if (!horse && choices.length === 0) return <p>Every horse on your list is already a lesson horse. <Link href="/horses">Add another horse</Link> first.</p>;
  return (
    <form action={action} className="grid gap-4">
      {horse ? <input type="hidden" name="horse" value={horse.animalId} /> : (
        <Field label="Horse" htmlFor={`${id}-h`}>
          <Select id={`${id}-h`} name="horse" required defaultValue="">
            <option value="" disabled>Pick a horse</option>
            {choices.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </Select>
        </Field>
      )}
      <p className="text-[15px] text-muted">Set the limits that matter for this horse; leave the others empty.</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Rides a day" htmlFor={`${id}-rd`}><TextInput id={`${id}-rd`} name="ridesDay" type="number" inputMode="numeric" min={1} max={50} defaultValue={l?.ridesDay ?? (horse ? "" : 3)} /></Field>
        <Field label="Minutes a day" htmlFor={`${id}-md`}><TextInput id={`${id}-md`} name="minutesDay" type="number" inputMode="numeric" min={1} max={1440} defaultValue={l?.minutesDay ?? ""} /></Field>
        <Field label="Rides a week" htmlFor={`${id}-rw`}><TextInput id={`${id}-rw`} name="ridesWeek" type="number" inputMode="numeric" min={1} max={300} defaultValue={l?.ridesWeek ?? (horse ? "" : 12)} /></Field>
        <Field label="Minutes a week" htmlFor={`${id}-mw`}><TextInput id={`${id}-mw`} name="minutesWeek" type="number" inputMode="numeric" min={1} max={10080} defaultValue={l?.minutesWeek ?? ""} /></Field>
      </div>
      <Field label="Note (optional)" htmlFor={`${id}-n`} hint="For example: no jumping, walk-trot riders only"><TextInput id={`${id}-n`} name="note" maxLength={300} defaultValue={horse?.note ?? ""} /></Field>
      {r && !r.ok && <Note r={r} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={pending} className="max-md:w-full">{pending ? "Saving..." : "Save limits"}</Button>
        {horse && (
          <Button variant="danger" disabled={removing} className="max-md:w-full"
            onClick={() => { if (!armed) return setArmed(true); startRemove(async () => onDone(await removeLimitsAction(horse.animalId))); }}>
            {armed ? "Tap again to stop tracking" : "Stop tracking this horse"}
          </Button>
        )}
      </div>
    </form>
  );
}
