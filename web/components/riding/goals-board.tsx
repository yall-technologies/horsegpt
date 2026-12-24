"use client";
import { SureButton } from "@core/ui/confirm-button";
import Link from "next/link";
import { useActionState, useEffect, useId, useOptimistic, useState, useTransition } from "react";
import { deleteGoalAction, deleteGoalLogAction, logGoalAction, saveGoalAction, setGoalPublicAction, type ActionResult } from "@/app/(app)/goals/actions";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Badge, Button, Chip, EmptyState, Icon } from "@core/ui";
import { cx } from "@core/ui/cx";
import { goalProgress, goalRule, streakWords, type GoalPeriod } from "@/lib/goals";
import type { Goal, GoalExtras, GoalLogRow } from "@/lib/data/riding";
import { Bar, Dialog, Note } from "./dialog";

type HorseOpt = { id: string; name: string };
type LogsBy = Record<string, GoalLogRow[]>;
type Change = { t: "add"; log: GoalLogRow } | { t: "remove"; id: string };

const PRESETS: { title: string; target: number; period: GoalPeriod; counts: "days" | "times"; source: "manual" | "rides" }[] = [
  { title: "Ride 5 days a week", target: 5, period: "week", counts: "days", source: "rides" },
  { title: "Haul to 10 rodeos", target: 10, period: "year", counts: "times", source: "manual" },
  { title: "Ride 150 days this year", target: 150, period: "year", counts: "days", source: "rides" },
  { title: "Practice the pattern 3 times a week", target: 3, period: "week", counts: "times", source: "manual" },
];

const fmtDay = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function GoalsBoard({ goals, logs, horses, today, extras = {} }: { goals: Goal[]; logs: LogsBy; horses: HorseOpt[]; today: string; extras?: Record<string, GoalExtras> }) {
  const [shown, change] = useOptimistic(logs, (cur: LogsBy, c: Change) => {
    if (c.t === "add") return { ...cur, [c.log.goalId]: [c.log, ...(cur[c.log.goalId] ?? [])] };
    const out: LogsBy = {};
    for (const [k, v] of Object.entries(cur)) out[k] = v.filter((l) => l.id !== c.id);
    return out;
  });
  const [, start] = useTransition();
  const [note, setNote] = useState<ActionResult | null>(null);
  const [editing, setEditing] = useState<Goal | "new" | null>(null);
  const [preset, setPreset] = useState<(typeof PRESETS)[number] | null>(null);
  const [logFor, setLogFor] = useState<Goal | null>(null);
  const [shareFor, setShareFor] = useState<Goal | null>(null);
  const names = new Map(horses.map((h) => [h.id, h.name]));

  const log = (g: Goal, on: string, amount: number, text: string | null) => start(async () => {
    change({ t: "add", log: { id: `tmp-${Date.now()}`, goalId: g.id, on, amount, note: text } });
    const r = await logGoalAction(g.id, on, amount, text);
    setNote(r.ok ? { ok: true, message: `Logged on "${g.title}" for ${on === today ? "today" : fmtDay(on)}.` } : r);
  });
  const remove = (l: GoalLogRow) => start(async () => {
    change({ t: "remove", id: l.id });
    setNote(await deleteGoalLogAction(l.id));
  });

  const allBadges = goals.flatMap((g) => goalProgress(g, (shown[g.id] ?? []).map((l) => ({ on: l.on, amount: l.amount })), today).badges.map((b) => ({ ...b, goal: g.title })));

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" icon="plus" onClick={() => { setPreset(null); setEditing("new"); }} className="max-md:w-full">Add a goal</Button>
        {goals.length > 0 && <p className="text-[15px] text-muted">{allBadges.length} {allBadges.length === 1 ? "badge" : "badges"} earned</p>}
      </div>
      <Note r={note} />

      {goals.length === 0 ? (
        <EmptyState icon="trophy" title="No goals yet"
          body="Set a goal like riding 5 days a week or hauling to 10 rodeos. Log it here, or let rides count by themselves, and keep your streak going.">
          <div className="flex flex-wrap justify-center gap-2">
            {PRESETS.map((p) => (
              <Chip key={p.title} size="suggest" onClick={() => { setPreset(p); setEditing("new"); }}>{p.title}</Chip>
            ))}
          </div>
        </EmptyState>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {goals.map((g) => {
            const gl = shown[g.id] ?? [];
            const p = goalProgress(g, gl.map((l) => ({ on: l.on, amount: l.amount })), today);
            const sw = streakWords(p.streak, g.period);
            const loggedToday = gl.some((l) => l.on === today);
            return (
              <li key={g.id} className="grid content-start gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
                <div className="flex items-start gap-3">
                  <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-teal"><Icon name="trophy" size={22} /></span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-[18px] long-text">{g.title}</h2>
                    <p className="text-[15px] text-muted">{goalRule(g)}{g.animalId && names.get(g.animalId) ? ` · ${names.get(g.animalId)}` : ""}{g.source === "rides" ? " · counts rides by itself" : ""}</p>
                    {extras[g.id]?.copiedFrom && <p className="text-[14.5px] text-muted">Copied from {extras[g.id]!.copiedFrom}&apos;s program</p>}
                  </div>
                  {extras[g.id]?.isPublic && <Badge tone="teal">Public</Badge>}
                  {p.met && <Badge tone="ok"><Icon name="check" size={14} />Met</Badge>}
                </div>
                <div className="grid gap-1.5">
                  <p className="flex flex-wrap items-baseline gap-x-2"><span className="num text-[22px] font-bold">{p.current}</span><span className="text-muted">of {p.target} {p.periodLabel}</span>
                    {p.daysLeftInPeriod != null && !p.met && <span className="text-[14.5px] text-muted">· {p.left} to go, {p.daysLeftInPeriod} {p.daysLeftInPeriod === 1 ? "day" : "days"} left</span>}</p>
                  <Bar pct={p.pct} label={`${g.title}: ${p.current} of ${p.target} ${p.periodLabel}`} tone={p.met ? "ok" : "teal"} />
                </div>
                {(sw || p.bestStreak > 1) && (
                  <p className="flex flex-wrap items-center gap-2 text-[15px]">
                    {sw && <Badge tone="teal">Streak: {sw}</Badge>}
                    {p.bestStreak > 1 && <span className="text-muted">Best: {streakWords(p.bestStreak, g.period)}</span>}
                  </p>
                )}
                {p.badges.length > 0 && (
                  <ul aria-label={`Badges for ${g.title}`} className="flex flex-wrap gap-2">
                    {p.badges.map((b) => (
                      <li key={b.id}><Badge tone="sample"><Icon name="ribbon" size={14} />{b.label}<span className="font-normal">· {fmtDay(b.earnedOn)}</span></Badge></li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-wrap gap-2">
                  {g.source === "manual" ? (
                    <Button variant={loggedToday && g.counts === "days" ? "secondary" : "primary"} size="sm" icon={loggedToday && g.counts === "days" ? "check" : "plus"}
                      disabled={loggedToday && g.counts === "days"} onClick={() => log(g, today, 1, null)}>
                      {loggedToday && g.counts === "days" ? "Done today" : g.counts === "days" ? "Log today" : "Log 1 today"}
                    </Button>
                  ) : (
                    <Link href="/lesson-horses" className="inline-flex min-h-12 items-center text-[15px]">Log a ride</Link>
                  )}
                  <Button size="sm" onClick={() => setLogFor(g)}>Log another day</Button>
                  <Button size="sm" variant="ghost" icon="pencil" onClick={() => setEditing(g)}>Edit</Button>
                  <Button size="sm" variant="ghost" icon="share" onClick={() => setShareFor(g)}>{extras[g.id]?.isPublic ? "Sharing settings" : "Share publicly"}</Button>
                </div>
                {gl.length > 0 && (
                  <details className="group">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1 font-semibold text-teal">Recent ({gl.length})<Icon name="chevronDown" size={18} className="group-open:rotate-180" /></summary>
                    <ul className="mt-1 divide-y divide-line rounded-[12px] border border-line">
                      {gl.slice(0, 8).map((l) => (
                        <li key={l.id} className="flex min-h-12 items-center gap-3 px-3 py-1.5">
                          <span className="num w-20 shrink-0 text-[15px] text-muted">{fmtDay(l.on)}</span>
                          <span className="min-w-0 flex-1 text-[15px] long-text">{l.auto ? "Ride from your log" : `${g.counts === "days" ? "Done" : `+${l.amount}`}${l.note ? ` · ${l.note}` : ""}`}</span>
                          {!l.auto && !l.id.startsWith("tmp-") && (
                            <SureButton size="sm" variant="ghost" onClick={() => remove(l)} aria-label={`Remove the log from ${fmtDay(l.on)}`}>Remove</SureButton>
                          )}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" || editing === null ? "Add a goal" : "Change goal"}>
        {editing !== null && <GoalForm goal={editing === "new" ? null : editing} preset={preset} horses={horses} today={today}
          onDone={(r) => { setNote(r); setEditing(null); }} />}
      </Dialog>
      <Dialog open={shareFor !== null} onClose={() => setShareFor(null)} title={shareFor ? `Share: ${shareFor.title}` : "Share"}>
        {shareFor && <ShareForm goal={shareFor} extra={extras[shareFor.id]} onDone={(r) => { setNote(r); setShareFor(null); }} />}
      </Dialog>
      <Dialog open={logFor !== null} onClose={() => setLogFor(null)} title={logFor ? `Log: ${logFor.title}` : "Log"}>
        {logFor && <LogForm goal={logFor} today={today} onLog={(on, n, t) => { log(logFor, on, n, t); setLogFor(null); }} />}
      </Dialog>
    </div>
  );
}

function LogForm({ goal, today, onLog }: { goal: Goal; today: string; onLog: (on: string, n: number, note: string | null) => void }) {
  const id = useId();
  const [on, setOn] = useState(today);
  const [n, setN] = useState("1");
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <form className="grid gap-4" onSubmit={(e) => {
      e.preventDefault();
      const amount = Math.floor(Number(n));
      if (!on || on > today) return setErr("Pick a day that has already happened.");
      if (!(amount >= 1)) return setErr("Log 1 or more.");
      onLog(on, amount, text.trim() || null);
    }}>
      <Field label="Day" htmlFor={`${id}-d`}><TextInput id={`${id}-d`} type="date" max={today} value={on} onChange={(e) => setOn(e.target.value)} required /></Field>
      {goal.counts === "times" && (
        <Field label="How many" htmlFor={`${id}-n`}><TextInput id={`${id}-n`} type="number" inputMode="numeric" min={1} max={10000} value={n} onChange={(e) => setN(e.target.value)} /></Field>
      )}
      <Field label="Note (optional)" htmlFor={`${id}-t`} hint="For example: the rodeo's name"><TextInput id={`${id}-t`} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      {err && <p role="alert" className="text-error">{err}</p>}
      <Button type="submit" variant="primary">Save</Button>
    </form>
  );
}

function GoalForm({ goal, preset, horses, today, onDone }: {
  goal: Goal | null; preset: (typeof PRESETS)[number] | null; horses: HorseOpt[]; today: string; onDone: (r: ActionResult) => void;
}) {
  const id = useId();
  const [r, action, pending] = useActionState(saveGoalAction, null);
  const [delArmed, setDelArmed] = useState(false);
  const [deleting, startDel] = useTransition();
  useEffect(() => { if (r?.ok) onDone(r); }, [r, onDone]);
  const d = goal ?? { title: preset?.title ?? "", target: preset?.target ?? 5, period: preset?.period ?? "week", counts: preset?.counts ?? "days", source: preset?.source ?? "manual", animalId: null, startsOn: today, endsOn: null };
  return (
    <form action={action} className="grid gap-4">
      {goal && <input type="hidden" name="id" value={goal.id} />}
      {!goal && !preset && (
        <div className="flex flex-wrap gap-2" aria-label="Ideas">
          {PRESETS.map((p) => (
            <Chip key={p.title} size="suggest" onClick={(e) => {
              const f = (e.currentTarget as HTMLElement).closest("form")!;
              (f.elements.namedItem("title") as HTMLInputElement).value = p.title;
              (f.elements.namedItem("target") as HTMLInputElement).value = String(p.target);
              (f.elements.namedItem("period") as HTMLSelectElement).value = p.period;
              (f.elements.namedItem("counts") as HTMLSelectElement).value = p.counts;
              (f.elements.namedItem("source") as HTMLSelectElement).value = p.source;
            }}>{p.title}</Chip>
          ))}
        </div>
      )}
      <Field label="Goal" htmlFor={`${id}-title`}><TextInput id={`${id}-title`} name="title" required maxLength={120} defaultValue={d.title} placeholder="For example: Ride 5 days a week" /></Field>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Field label="Target" htmlFor={`${id}-target`}><TextInput id={`${id}-target`} name="target" type="number" inputMode="numeric" min={1} max={100000} required defaultValue={d.target} /></Field>
        <Field label="Counting" htmlFor={`${id}-counts`}>
          <Select id={`${id}-counts`} name="counts" defaultValue={d.counts}><option value="days">Days</option><option value="times">Times</option></Select>
        </Field>
        <Field label="Per" htmlFor={`${id}-period`} className="col-span-2 md:col-span-1">
          <Select id={`${id}-period`} name="period" defaultValue={d.period}>
            <option value="day">Day</option><option value="week">Week</option><option value="month">Month</option><option value="year">Year</option><option value="total">In total</option>
          </Select>
        </Field>
      </div>
      <Field label="How it counts" htmlFor={`${id}-source`} hint="Rides count from the lesson horse log (and the training log, when you have one).">
        <Select id={`${id}-source`} name="source" defaultValue={d.source}>
          <option value="manual">I log it here</option><option value="rides">Count my rides by themselves</option>
        </Select>
      </Field>
      <Field label="Horse (optional)" htmlFor={`${id}-horse`}>
        <Select id={`${id}-horse`} name="horse" defaultValue={d.animalId ?? ""}>
          <option value="">Any horse</option>
          {horses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Starts" htmlFor={`${id}-starts`}><TextInput id={`${id}-starts`} name="starts" type="date" defaultValue={d.startsOn} /></Field>
        <Field label="Ends (optional)" htmlFor={`${id}-ends`}><TextInput id={`${id}-ends`} name="ends" type="date" defaultValue={d.endsOn ?? ""} /></Field>
      </div>
      {r && !r.ok && <Note r={r} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={pending} className="max-md:w-full">{pending ? "Saving..." : goal ? "Save changes" : "Add goal"}</Button>
        {goal && (
          <Button variant="danger" icon="trash" disabled={deleting} className={cx("max-md:w-full")}
            onClick={() => { if (!delArmed) { setDelArmed(true); return; } startDel(async () => onDone(await deleteGoalAction(goal.id))); }}>
            {delArmed ? "Tap again to delete" : "Delete goal"}
          </Button>
        )}
      </div>
    </form>
  );
}

// Make a goal a public program other members can find and copy, or take it back to private.
function ShareForm({ goal, extra, onDone }: { goal: Goal; extra: GoalExtras | undefined; onDone: (r: ActionResult) => void }) {
  const id = useId();
  const [about, setAbout] = useState(extra?.about ?? "");
  const [pending, start] = useTransition();
  const go = (pub: boolean) => start(async () => onDone(await setGoalPublicAction(goal.id, pub, about)));
  return (
    <div className="grid gap-4">
      <p>{extra?.isPublic ? "This goal is public. Members can see it, and copy it to their own goals with your name on it." : "Public means any member can see this goal, and copy it to their own goals with your name on it. Your logs and progress are never shared."}</p>
      <Field label="What is this program for? (optional)" htmlFor={`${id}-about`} hint="For example: how I get a young horse fit for the season.">
        <textarea id={`${id}-about`} className="input" rows={3} maxLength={500} value={about} onChange={(e) => setAbout(e.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={pending} onClick={() => go(true)} className="max-md:w-full">{extra?.isPublic ? "Save" : "Share publicly"}</Button>
        {extra?.isPublic && <Button disabled={pending} onClick={() => go(false)} className="max-md:w-full">Make private</Button>}
      </div>
    </div>
  );
}
