"use client";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { clockAction, deleteShiftAction, handoffAction, shiftAction, type Result } from "@/app/(app)/barn/team/actions";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button, Card } from "@core/ui";
import { cx } from "@core/ui/cx";
import { addDays, dayShort } from "@/lib/care-dates";
import { hm, shiftHours, type Shift } from "@/lib/barn-hours";
import { toggleAssignee } from "@/lib/barn-team";
import { whereAmI, type Spot } from "@features/barn-manager";
import { sendOrKeep, useKept } from "@features/barn-manager";
import type { Person } from "./team-forms";

const clock12 = (t: string) => { const [h = 0, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

const phoneTime = (at: string) => new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/** Clock in and out. Shows how long you have been in. */
export function ClockCard({ barn, since, sinceLabel }: { barn: string; since: string | null; sinceLabel: string | null }) {
  const [r, setR] = useState<Result | null>(null);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const [ask, setAsk] = useState<{ spot: Spot | null; feet?: number } | null>(null);
  const [why, setWhy] = useState("");
  // With no signal the card follows what this phone wrote down, so clocking in and then out are two pieces of work.
  const last = useKept().mine.findLast((w) => w.kind === "clock" && w.args.barn === barn && !w.no);
  const inNow = last ? last.args.dir === "in" : Boolean(since);
  // A barn that wants people there asks for the phone's spot first, and for a reason only when that doesn't settle it.
  const go = (dir: "in" | "out") => start(async () => {
    const said = note, work = { kind: "clock", target: `clock:${crypto.randomUUID()}`, label: dir === "in" ? "Clock in" : "Clock out", args: { barn, dir, note: said } };
    let spot = ask?.spot ?? null;
    const tell = (): Promise<Awaited<ReturnType<typeof clockAction>>> => sendOrKeep(work, () => clockAction(barn, dir, said, spot, why));
    let x = await tell();
    if (x.ask === "no_location" && !spot && (spot = await whereAmI())) x = await tell();
    if (x.ask) { setAsk({ spot, feet: x.feet }); setR(null); return; }
    setR(x); setAsk(null); setWhy(""); setNote("");
  });
  return (
    <Card className="grid gap-3" aria-label="Time clock">
      <h2>Time clock</h2>
      {last ? <p className="text-[17px]" data-testid="clock-state"><span>{inNow ? "This phone has you clocked in at" : "This phone has you clocked out at"}</span> <span>{phoneTime(last.at)}</span></p>
        : since ? <p className="text-[17px]" data-testid="clock-state">You have been clocked in since {sinceLabel}.</p> : <p className="text-muted" data-testid="clock-state">You are clocked out.</p>}
      {!inNow && <TextInput aria-label="Note (optional)" placeholder="Note (optional), for example: early feed" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} />}
      {ask && !inNow && (
        <Field label={ask.spot ? "You look away from the barn. Say why" : "This phone didn't share where it is. Say why you're clocking in"} htmlFor="clock-why" hint="Your manager sees this. Where you are isn't kept.">
          <TextInput id="clock-why" value={why} maxLength={300} onChange={(e) => setWhy(e.target.value)} aria-describedby="clock-why-hint" />
        </Field>
      )}
      <div>
        {inNow ? <Button variant="primary" icon="clock" disabled={pending} onClick={() => go("out")} className="max-md:w-full">Clock out</Button>
          : <Button variant="primary" icon="clock" disabled={pending || Boolean(ask && !why.trim())} onClick={() => go("in")} className="max-md:w-full">{ask ? "Clock in anyway" : "Clock in"}</Button>}
      </div>
      <Note r={r} />
    </Card>
  );
}

export type HandoffRow = { id: string; by: string; when: string; text: string };
/** Notes for whoever works the next shift. */
export function HandoffBox({ barn, notes }: { barn: string; notes: HandoffRow[] }) {
  const [r, run, pending] = useActionState<Result | null, FormData>(async (p, f) => { const x = await handoffAction(p, f); return x; }, null);
  return (
    <Card className="grid gap-3" aria-label="Hand-off notes">
      <h2>Hand-off notes</h2>
      <p className="text-muted">Leave a note for the next shift: who was off their feed, what is running low, what is left undone.</p>
      <form action={run} className="grid gap-3">
        <input type="hidden" name="barn" value={barn} />
        <Field label="Note for the next shift" htmlFor="ho-text"><TextArea id="ho-text" name="text" rows={3} required maxLength={3900} /></Field>
        <div><Button type="submit" variant="primary" icon="send" disabled={pending}>{pending ? "Saving..." : "Leave note"}</Button></div>
        <Note r={r} />
      </form>
      {notes.length > 0 && (
        <ul className="divide-y divide-line rounded-[12px] border border-line" aria-label="Recent hand-off notes">
          {notes.map((n) => <li key={n.id} className="px-3 py-2"><p className="long-text">{n.text}</p><p className="text-[14.5px] text-muted">{n.by}, {n.when}</p></li>)}
        </ul>
      )}
    </Card>
  );
}

/** The week of shifts: a column per day, who works when, and a form to add one. */
export function ShiftWeek({ barn, weekStart, shifts, people, canEdit, me, today }: { barn: string; weekStart: string; shifts: Shift[]; people: Person[]; canEdit: boolean; me: string | null; today: string }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const names = new Map(people.map((p) => [p.userId, p.userId === me ? "You" : p.name]));
  const [r, run, pending] = useActionState<Result | null, FormData>(shiftAction, null);
  const [who, setWho] = useState<string[]>([]);
  const [del, startDel] = useTransition();
  const [dr, setDr] = useState<Result | null>(null);
  const q = (w: string) => `/barn/team?barn=${barn}&tab=shifts&week=${w}`;
  const planned = new Map<string, number>();
  for (const s of shifts) for (const u of s.userIds) planned.set(u, (planned.get(u) ?? 0) + shiftHours(s));
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={q(addDays(weekStart, -7))} className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-line px-4 font-semibold no-underline">Last week</Link>
        <h2 className="flex-1 text-center text-[18px]">Week of {dayShort(weekStart)}</h2>
        <Link href={q(addDays(weekStart, 7))} className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-line px-4 font-semibold no-underline">Next week</Link>
      </div>
      <ul className="grid gap-2 md:grid-cols-7" aria-label="Shifts this week">
        {days.map((d) => (
          <li key={d} className={cx("grid content-start gap-1 rounded-[14px] border p-2.5", d === today ? "border-teal bg-teal-soft" : "border-line bg-card")} aria-label={dayShort(d)}>
            <h3 className="text-[15px]">{dayShort(d)}</h3>
            {shifts.filter((s) => s.date === d).map((s) => (
              <div key={`${s.eventId}${s.date}`} className="rounded-[10px] bg-white p-2 text-[14.5px]">
                <p className="font-semibold">{clock12(s.start)}{s.end ? ` to ${clock12(s.end)}` : ""}</p>
                <p className="long-text">{s.userIds.map((u) => names.get(u) ?? "Team member").join(", ") || "Nobody yet"}</p>
                {canEdit && <Button size="sm" variant="ghost" disabled={del} onClick={() => startDel(async () => setDr(await deleteShiftAction(s.eventId)))} aria-label={`Remove shift ${dayShort(d)} ${clock12(s.start)}`}>Remove</Button>}
              </div>
            ))}
            {!shifts.some((s) => s.date === d) && <p className="text-[14px] text-muted">No shifts</p>}
          </li>
        ))}
      </ul>
      <Note r={dr} />
      {planned.size > 0 && <p className="text-[15px] text-muted">Planned this week: {[...planned].map(([u, h]) => `${names.get(u) ?? "Team member"} ${hm(h)}`).join(", ")}.</p>}
      {canEdit ? (
        <Card className="grid gap-3">
          <h2>Add a shift</h2>
          <form action={run} className="grid gap-4">
            <input type="hidden" name="barn" value={barn} />
            {who.map((w) => <input key={w} type="hidden" name="assignee" value={w} />)}
            <div className="grid gap-4 md:grid-cols-3">
              <Field label="Day" htmlFor="sh-date"><TextInput id="sh-date" name="date" type="date" required defaultValue={days.includes(today) ? today : weekStart} /></Field>
              <Field label="Starts" htmlFor="sh-start"><TextInput id="sh-start" name="start" type="time" required defaultValue="07:00" /></Field>
              <Field label="Ends" htmlFor="sh-end"><TextInput id="sh-end" name="end" type="time" required defaultValue="15:00" /></Field>
            </div>
            <Field label="Name (optional)" htmlFor="sh-title"><TextInput id="sh-title" name="title" maxLength={80} placeholder="Morning shift" /></Field>
            <fieldset className="grid gap-1">
              <legend className="mb-1 font-semibold">Who works it</legend>
              {people.map((p) => <label key={p.userId} className="flex min-h-12 items-center gap-3"><input type="checkbox" checked={who.includes(p.userId)} onChange={() => setWho(toggleAssignee(who, p.userId))} className="h-5 w-5" />{p.name}{p.userId === me ? " (you)" : ""}</label>)}
            </fieldset>
            <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="weekly" className="h-5 w-5" />Repeat every week</label>
            <div><Button type="submit" variant="primary" icon="plus" disabled={pending}>{pending ? "Adding..." : "Add shift"}</Button></div>
            <Note r={r} />
          </form>
        </Card>
      ) : <p className="text-muted">Only people who can edit at this barn can plan shifts.</p>}
    </div>
  );
}
