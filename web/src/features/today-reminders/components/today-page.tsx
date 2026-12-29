import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DueList } from "./due-list";
import { HorsesPanel } from "./horses-panel";
import { AddItem } from "./add-item";
import { newValues } from "./item-form/start-values";
import { DaySummary } from "./summary/day-summary";
import { UndoBar } from "./undo-bar";
import { MeToday } from "./me-today";
import { RoundsToday } from "./rounds-today";
import { QuickLogBox } from "@/components/quick-log/quick-log-box";
import { RidingToday } from "@/components/riding/today-cards";
import { TzCookie } from "@/components/care/tz-cookie";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { Icon } from "@core/ui/icons";
import { dayTitle, dueWords, shortDate } from "@/lib/care-dates";
import { getMyBarn } from "@/lib/data/care";
import { formChoices } from "../data/item-data";
import { foldMissed, foldRepeats } from "../domain/missed";
import { careContext } from "../data/care-context";
import { getLang } from "@core/i18n/server";
import { dateLocale } from "@features/today-reminders/domain/date-locale";
import { makeT } from "@core/i18n";
import { loadDaysheetRules } from "../data/load-daysheet-rules";
import { todayOn } from "../data/today-on";
import { splitTodayItems } from "../domain/today-split";
import { TodayGate } from "./today-gate";

export const todayMetadata: Metadata = { title: "Today" };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export async function TodayPage() {
  if (!(await todayOn())) return <TodayGate>{null}</TodayGate>;
  const rules = await loadDaysheetRules();
  const [c, barn, lang, choices] = await Promise.all([careContext({ days: rules.todayHorizonDays }), getMyBarn(), getLang(), formChoices()]);
  const t = makeT(lang);
  const locale = dateLocale(lang);
  const { today, tz, horses, names, items } = c;
  const { mine, overdue: late, dueToday, thisWeek, later } = splitTodayItems(items, today, rules.dueWeekDays);
  const overdue = foldMissed(late);
  const week = foldRepeats(thisWeek);
  // Nothing came back at all: say so once above, never "Nothing due today".
  const loaded = !c.failed || items.length > 0;

  return (
    <>
      <TzCookie current={tz} /><UndoBar />
      <div className="mb-5 mt-1 flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <h1 className="long-text">{barn ? t("today.at", { barn: barn.name }) : t("today.title")}</h1>
          <p className="mt-1 text-[15px] text-muted md:text-base">{cap(dayTitle(today, locale))}{horses.length > 0 && <> · {horses.length} {horses.length === 1 ? t("today.horse") : t("today.horses")}</>}</p>
          {overdue.length + dueToday.length + week.length > 0 && (
            <p className="mt-1 font-semibold">{overdue.length > 0 && <><span className="text-error">{overdue.length} <span>overdue</span></span>, </>}{dueToday.length} <span>due today</span>, {week.length} <span>later this week</span></p>
          )}
        </div>
        <div className="flex w-full flex-wrap gap-2 md:w-auto">
          <AddItem start={newValues({ date: today }, rules)} choices={choices} alertsMax={rules.alertsMax} className="max-md:w-full" />
          <ButtonLink href="/reminders" size="sm" className="max-md:flex-1">Reminders</ButtonLink>
          <ButtonLink href="/calendar" size="sm" className="max-md:flex-1">Calendar</ButtonLink>
        </div>
      </div>

      <div className="mb-5"><QuickLogBox /></div>

      {c.failed && (
        <div role="alert" className="mb-5 grid gap-3 rounded-[16px] border border-error-line bg-error-soft p-4">
          <p className="flex items-start gap-2 font-semibold"><Icon name="alert" className="mt-0.5 text-error" />
            {horses.length ? t("today.someFailed") : t("today.allFailed")}</p>
          <p>{t("today.failedWhy")}</p>
          <ButtonLink href="/today" size="sm" icon="retry" className="justify-self-start">{t("today.tryAgain")}</ButtonLink>
        </div>
      )}

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-x-7">
        <div className="min-w-0">
          <Suspense fallback={null}><DaySummary c={c} lang={lang} weekDays={rules.dueWeekDays} /></Suspense>
          {loaded && (
            <>
            {overdue.length > 0 && (
              <section aria-labelledby="h-overdue" className="mb-6">
                <h2 id="h-overdue" className="mb-2.5 flex items-center gap-2"><Icon name="alert" className="text-error" />{t("today.overdue")}</h2>
                <DueList items={overdue} names={names} tz={tz} today={today} mode="day" label="Overdue" max={rules.dueListCap} lang={lang} />
              </section>
            )}

            <section aria-labelledby="h-today" className="mb-6">
              <h2 id="h-today" className="mb-2.5">{t("today.dueToday")}</h2>
              {dueToday.length ? (
                <DueList items={dueToday} names={names} tz={tz} today={today} mode="time" label="Due today" max={rules.dueListCap} lang={lang} />
              ) : (
                <div className="rounded-[16px] border border-line bg-card p-4">
                  <p className="font-semibold">{t("today.nothingToday")}</p>
                  <p className="text-[15px] text-muted">
                    {thisWeek[0] ? t("today.next", { title: thisWeek[0].title, when: dueWords(thisWeek[0].on, today, lang).toLowerCase() })
                      : later ? t("today.next", { title: later.title, when: shortDate(later.on, today, locale) })
                      : t("today.addSomething")}
                  </p>
                  <p className="mt-2 flex flex-wrap gap-3 text-[15px]">
                    <Link href="/calendar">See the calendar</Link>
                    <Link href="/reminders">Set a reminder</Link>
                  </p>
                </div>
              )}
            </section>
            </>
          )}
          <MeToday today={today} tz={tz} mine={mine} />
          <RoundsToday today={today} />
          {loaded && (
            <section aria-labelledby="h-week" className="mb-6">
              <h2 id="h-week" className="mb-2.5">{t("today.thisWeek")}</h2>
              {week.length ? (
                <DueList items={week} names={names} tz={tz} today={today} mode="day" label="This week" max={rules.dueListCap} lang={lang} />
              ) : (
                <p className="rounded-[16px] border border-line bg-card p-4 text-muted">{t("today.nothingWeek")} <Link href="/calendar">{t("today.openCalendar")}</Link> {t("today.toSeeFurther")}</p>
              )}
            </section>
          )}
        </div>
        <div className="mb-6 min-w-0">
          {horses.length > 0 ? <HorsesPanel horses={horses} names={names} items={items} today={today} shown={rules.horsesShown} t={t} lang={lang} /> : !c.failed && (
            <EmptyState icon="horse" title={t("today.firstHorse")} body={t("today.firstHorseBody")} action={{ label: t("today.addHorse"), href: "/horses" }} />
          )}
        </div>
      </div>
      <RidingToday today={today} />
    </>
  );
}
