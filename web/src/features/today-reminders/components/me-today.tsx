import Link from "next/link";
import { Icon } from "@core/ui/icons";
import { dayShort, dueWords, ymdIn } from "@/lib/care-dates";
import { assignedItems } from "../data/assigned-items";
import { listGoals } from "@/lib/data/riding";
import { myEntries } from "@/lib/data/events";
import { listThreads } from "@/lib/data/messages";
import type { Occurrence } from "../data/calendar-types";
import { itemHref } from "../domain/item-href";
import { foldMissed, isFolded } from "../domain/missed";
import { ClearMissedButton, DoneButton } from "./item-buttons";

const ASSIGNED_AHEAD_DAYS = 7;
const JOBS_SHOWN = 5;
const SHOWS_SHOWN = 4;
const REMINDERS_SHOWN = 6;
const THREAD_NAMES_SHOWN = 3;

// "Me" on Today: what is mine, apart from the horses. My own reminders (no horse), jobs given to me,
// the shows I'm entered in, and messages waiting. Goals and streaks are the cards above. Each part fails alone and
// says nothing when it has nothing (no made-up rows).
export async function MeToday({ today, tz, mine }: { today: string; tz: string; mine: Occurrence[] }) {
  const [assigned, entries, threads] = await Promise.all([assignedItems({ onlyMine: true, days: ASSIGNED_AHEAD_DAYS }), myEntries(), listThreads()]);
  const jobs = assigned.rows.filter((a) => a.status === "open" && ymdIn(a.occursAt, tz) <= today).slice(0, JOBS_SHOWN);
  const shows = entries.rows.filter((e) => e.status !== "scratched" && e.status !== "cancelled" && e.starts_on >= today).sort((a, b) => a.starts_on.localeCompare(b.starts_on)).slice(0, SHOWS_SHOWN);
  const waiting = threads.rows.filter((t) => t.unread > 0);
  const unread = waiting.reduce((n, t) => n + t.unread, 0);
  const myItems = foldMissed(mine.filter((o) => o.on <= today)).slice(0, REMINDERS_SHOWN);
  const nextMine = mine.find((o) => o.on > today) ?? null;
  const empty = !myItems.length && !jobs.length && !shows.length && !waiting.length;

  return (
    <section aria-labelledby="h-me" className="mb-6 grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="h-me" className="flex-1 text-[18px]">Me</h2>
        <Link href="/reminders" className="min-h-11 content-center text-[15px] font-semibold">Remind me about something</Link>
      </div>
      {empty && (
        <p className="text-muted">
          Nothing for you today.{nextMine ? <> Next: <Link href={itemHref(nextMine.id, nextMine.occursAt)}>{nextMine.title}</Link>, {dueWords(nextMine.on, today).toLowerCase()}.</> : <> <Link href="/reminders">Add a reminder for yourself</Link> and it shows here.</>}
        </p>
      )}
      {myItems.length > 0 && (
        <div>
          <p className="font-bold">My reminders</p>
          <ul className="mt-1 grid gap-1">
            {myItems.map((o) => (
              <li key={`${o.id}-${o.occursAt}`} className="flex flex-wrap items-center gap-2">
                <Icon name={o.on < today ? "alert" : "bell"} size={18} className={o.on < today ? "mt-0.5 shrink-0 text-error" : "mt-0.5 shrink-0 text-teal"} />
                {/* Tapping a reminder opens it, with everything you can do about it. */}
                <Link href={itemHref(o.id, o.occursAt)} className="long-text min-h-11 min-w-0 flex-1 basis-40 content-center">{o.title} <span className="text-[15px] font-normal text-muted">{o.on < today ? `${isFolded(o) ? `missed ${o.missed} times since` : "was"} ${dayShort(o.on)}` : "today"}</span></Link>
                {isFolded(o) ? <ClearMissedButton id={o.id} at={o.occursAt} title={o.title} /> : <DoneButton id={o.id} at={o.occursAt} title={o.title} />}
              </li>
            ))}
          </ul>
        </div>
      )}
      <MyGoals />
      {jobs.length > 0 && (
        <div>
          <p className="font-bold">Jobs for me</p>
          <ul className="mt-1 grid gap-1">
            {jobs.map((a) => <li key={`${a.eventId}-${a.plannedAt}`} className="flex flex-wrap items-center gap-2"><span className="min-w-0 flex-1 basis-40 long-text"><Link href={itemHref(a.eventId, a.plannedAt)}>{a.title}</Link>{a.animalName ? <span className="text-[15px] text-muted"> · {a.animalName}</span> : null}</span><DoneButton id={a.eventId} at={a.plannedAt} title={a.title} /></li>)}
          </ul>
          <Link href="/barn" className="text-[15px]">Open the barn</Link>
        </div>
      )}
      {shows.length > 0 && (
        <div>
          <p className="font-bold">My upcoming entries</p>
          <ul className="mt-1 grid gap-1">
            {shows.map((e) => (
              <li key={e.entry_id} className="long-text">
                <Link href="/events">{e.event_name}</Link>
                <span className="text-[15px] text-muted"> · {dayShort(e.starts_on)} · {e.class_name}{e.horse_name ? ` · ${e.horse_name}` : ""}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {waiting.length > 0 && (
        <p className="flex items-center gap-2">
          <Icon name="bell" size={18} className="shrink-0 text-teal" />
          <Link href="/messages" className="font-semibold">{unread} {unread === 1 ? "message" : "messages"} waiting</Link>
          <span className="text-[15px] text-muted long-text">from {waiting.slice(0, THREAD_NAMES_SHOWN).map((t) => t.other_name).join(", ")}{waiting.length > THREAD_NAMES_SHOWN ? ` and ${waiting.length - THREAD_NAMES_SHOWN} more` : ""}</span>
        </p>
      )}
    </section>
  );
}

async function MyGoals() {
  const g = await listGoals();
  const GOAL_SHOWN = 4;
  const open = g.goals.slice(0, GOAL_SHOWN);
  if (!open.length) return null;
  return (
    <div>
      <p className="font-bold">My goals</p>
      <ul className="mt-1 grid gap-1">
        {open.map((goal) => <li key={goal.id}><Link href="/ride/goals" className="long-text">{goal.title}</Link></li>)}
      </ul>
    </div>
  );
}
