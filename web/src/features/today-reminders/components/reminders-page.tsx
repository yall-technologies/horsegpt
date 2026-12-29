import type { Metadata } from "next";
import Link from "next/link";
import { DueSoon } from "./due-soon";
import { AlertTimesSummary } from "./alert-times-card";
import { ReminderRow } from "./reminder-row";
import { AddItem } from "./add-item";
import { newValues } from "./item-form/start-values";
import { SetReminderForm } from "./reminders-ui";
import { UndoBar } from "./undo-bar";
import { TzCookie } from "@/components/care/tz-cookie";
import { QuickLogBox } from "@/components/quick-log/quick-log-box";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { ButtonLink } from "@core/ui/button";
import { reminderKind } from "@/lib/barn-team";
import { dayShort, timeIn, todayIn, addDays } from "@/lib/care-dates";
import { formChoices } from "../data/item-data";
import { myReminders } from "../data/reminders-data";
import { listCalendar } from "../data/calendar-read";
import { callName, listHorses } from "@/lib/data/care";
import { dueList } from "../data/due-data";
import { intervalsOf, midSentence, SOURCES } from "../domain/due-rules";
import { loadDaysheetRules } from "../data/load-daysheet-rules";
import { todayOn } from "../data/today-on";
import { TodayGate } from "./today-gate";
import { getTz } from "@core/config/tz";

export const remindersMetadata: Metadata = { title: "Reminders" };
const SOURCE_PREVIEW = 2;
const ASK_AI = "Set a reminder for me. Ask me what is missing.";

export async function RemindersPage() {
  if (!(await todayOn())) return <TodayGate>{null}</TodayGate>;
  const tz = await getTz();
  const today = todayIn(tz);
  const rules = await loadDaysheetRules();
  const intervals = intervalsOf(rules);
  const [rem, upcoming, due, horses, choices] = await Promise.all([
    myReminders(tz), listCalendar(today, addDays(today, rules.dueHorizonDays), tz), dueList(), listHorses(), formChoices(),
  ]);
  const seen = new Set<string>();
  const items = upcoming.rows.filter((o) => !seen.has(o.id) && !!seen.add(o.id)).slice(0, rules.reminderPickLimit)
    .map((o) => ({ id: o.id, label: `${dayShort(o.on)}: ${o.title}` }));
  const emailOn = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
  return (
    <>
      <TzCookie current={tz} /><UndoBar />
      <PageHeader title="Reminders" sub={<>Everything due for you and the barn, in one list. Add dates on the <Link href="/calendar">calendar</Link>, or see the day on <Link href="/today">Today</Link>.</>} />
      <div className="grid max-w-3xl gap-8">
        <section aria-labelledby="h-soon" className="grid gap-3">
          <h2 id="h-soon">Due soon</h2>
          {due.failed && due.items.length === 0 ? <ErrorState title="Your due list didn't load." body={<>It may be a weak signal. <Link href="/reminders">Reload the page</Link> to try again.</>} />
            : <DueSoon items={due.items} horses={horses.rows.map((h) => ({ id: h.id, name: callName(h) }))} today={today} rules={rules} openDates />}
          <p className="text-[15px] text-muted long-text">
            Dates that are not booked yet are worked out from the last record: farrier {midSentence(intervals.farrier?.words)}, dental {midSentence(intervals.dental?.words)}, Coggins {midSentence(intervals.coggins?.words)}.{" "}
            {SOURCES.slice(0, SOURCE_PREVIEW).map((s, i) => <span key={s.id}>{i > 0 && "; "}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a></span>)}.
          </p>
        </section>

        {rem.state === "missing" ? <NotSwitchedOn what="Reminders" />
          : rem.state === "error" ? <ErrorState title="Your reminders didn't load." body={<>It may be a weak signal. <Link href="/reminders">Reload the page</Link> to try again.</>} />
          : rem.rows.length === 0 ? <EmptyState icon="bell" title="No reminders have fired" body="When a reminder you set comes due, it shows up here." action={{ label: "Set a reminder", href: "/reminders#remind-me" }} />
          : (
            <section aria-labelledby="h-due" className="grid gap-3">
              <h2 id="h-due">Reminders that went off</h2>
              <ul className="grid gap-3">
                {rem.rows.map((r) => (
                  <ReminderRow key={r.id} id={r.id} kind={reminderKind(r.kind)} title={r.title}
                    eventId={r.event_id} plannedAt={r.planned_at} snoozeMinutes={rules.snoozeMinutes}
                    when={r.occurs_at && !r.allDay ? `${dayShort(r.day)} ${timeIn(r.occurs_at, tz)}` : dayShort(r.day)} />
                ))}
              </ul>
            </section>
          )}
        <Card className="grid gap-3" id="remind-me">
          <h2>Remind me about something</h2>
          <p className="text-[15px] text-muted">Say it or type it in one sentence, and check the card before it saves. Or fill it in yourself.</p>
          <QuickLogBox placeholder='Like "remind me Friday at 2 to call the vet"' />
          <div className="flex flex-wrap gap-2">
            <AddItem label="Fill it in yourself" variant="secondary" start={newValues({ date: today, isPrivate: true }, rules)} choices={choices} alertsMax={rules.alertsMax} />
            <ButtonLink href={`/chat?q=${encodeURIComponent(ASK_AI)}`} size="sm" icon="chat">Ask the AI to set it</ButtonLink>
          </div>
        </Card>
        <Card className="grid gap-3">
          <h2>Set a reminder on a date you already have</h2>
          {items.length === 0 ? <p className="text-muted">You have no upcoming dates yet. <Link href="/calendar?add=1">Add one on the calendar</Link> first.</p> : <SetReminderForm items={items} />}
        </Card>
        <Card className="grid gap-2">
          <h2>How reminders reach you</h2>
          <ul className="grid gap-1.5 text-[16px] long-text">
            <li><span className="font-semibold">In the app:</span> they show here and on <Link href="/today">Today</Link>.</li>
            <li><span className="font-semibold">Email:</span> {emailOn ? "on. Pick Email when you set a reminder, and it goes to the email on your account." : "not switched on for this site yet. Reminders still show in the app."}</li>
            <li><span className="font-semibold">Your phone&apos;s calendar:</span> <Link href="/settings#calendar-link">turn on the calendar link</Link> and every date here, including truck and trailer dates, shows in Google or Apple Calendar.</li>
            <li><AlertTimesSummary /></li>
            <li>Text messages are not on. Use in-app or email reminders, or the calendar link.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}
