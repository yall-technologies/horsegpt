import type { Metadata } from "next";
import Link from "next/link";
import { ReminderRow, SetReminderForm } from "@/components/barn/reminders-ui";
import { TzCookie } from "@/components/care/tz-cookie";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { Card, EmptyState, ErrorState, PageHeader } from "@/components/ui";
import { reminderKind } from "@/lib/barn-team";
import { dayShort, timeIn, todayIn, ymdIn, addDays } from "@/lib/care-dates";
import { myReminders } from "@/lib/data/barn-team";
import { listCalendar } from "@/lib/data/calendar";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Reminders" };

// Reminders that are due now, with a way to dismiss each, and a form to set one on an upcoming date.
export default async function RemindersPage() {
  const tz = await getTz();
  const today = todayIn(tz);
  const [rem, upcoming] = await Promise.all([myReminders(), listCalendar(today, addDays(today, 60), tz)]);
  const seen = new Set<string>();
  const items = upcoming.rows.filter((o) => !seen.has(o.id) && !!seen.add(o.id)).slice(0, 100)
    .map((o) => ({ id: o.id, label: `${dayShort(o.on)}: ${o.title}` }));
  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Reminders" sub={<>What is due now. Set reminders when you add a date on the <Link href="/calendar">calendar</Link>, or pick one below.</>} />
      <div className="grid max-w-3xl gap-6">
        {rem.state === "missing" ? <NotSwitchedOn what="Reminders" />
          : rem.state === "error" ? <ErrorState title="Your reminders didn't load." body="It may be a weak signal. Reload the page to try again." />
          : rem.rows.length === 0 ? <EmptyState icon="bell" title="Nothing due right now" body="When a reminder you set comes due, it shows up here." />
          : (
            <section aria-labelledby="h-due" className="grid gap-3">
              <h2 id="h-due">Due now</h2>
              <ul className="grid gap-3">
                {rem.rows.map((r) => (
                  <ReminderRow key={r.id} id={r.id} kind={reminderKind(r.kind)} title={r.title}
                    when={r.occurs_at ? `${dayShort(ymdIn(r.occurs_at, tz))} ${timeIn(r.occurs_at, tz)}` : dayShort(ymdIn(r.due_at, tz))} />
                ))}
              </ul>
            </section>
          )}
        <Card className="grid gap-3">
          <h2>Set a reminder</h2>
          {items.length === 0 ? <p className="text-muted">You have no upcoming dates yet. <Link href="/calendar?add=1">Add one on the calendar</Link> first.</p> : <SetReminderForm items={items} />}
          <p className="text-[15px] text-muted">Email reminders go to the email on your account. Text messages are not on.</p>
        </Card>
      </div>
    </>
  );
}
