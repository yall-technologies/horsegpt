import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AreaTag } from "@/components/care/area-icon";
import { TzCookie } from "@/components/care/tz-cookie";
import { dayTitle, dueWords, shortDate, timeIn, todayIn, ymdIn } from "@/lib/care-dates";
import type { Lang } from "@core/i18n";
import { dateLocale } from "@features/today-reminders/domain/date-locale";
import { getLang } from "@core/i18n/server";
import { getTz } from "@core/config/tz";
import { Badge, ErrorState, Icon } from "@core/ui";
import { areaOf } from "../../data/calendar-types";
import { formChoices, loadItem } from "../../data/item-data";
import type { FormChoices, ItemDetail } from "../../data/item-types";
import { loadDaysheetRules } from "../../data/load-daysheet-rules";
import { todayOn } from "../../data/today-on";
import { TodayGate } from "../today-gate";
import { itemHref } from "../../domain/item-href";
import { clockIn, lastDay } from "../../domain/when";
import { ClearMissedButton } from "../item-buttons";
import { valuesOf } from "../item-form/start-values";
import { UndoBar } from "../undo-bar";
import { ItemBar } from "./item-bar";
import { ItemFacts, ItemHistory } from "./item-facts";
import { MareChecks, type SaveCheck } from "./mare-checks";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ at?: string }> };
type Saves = { saveMareCheck: SaveCheck };
export const itemMetadata: Metadata = { title: "Date" };

/** The form can always keep what the item has now, even a horse or barn that isn't on the member's own list. */
function withCurrent(c: FormChoices, i: ItemDetail): FormChoices {
  const horses = [...c.horses, ...i.horses.filter((h) => !c.horses.some((x) => x.id === h.id))];
  const known = !i.barnId || c.barns.some((b) => b.id === i.barnId);
  return { ...c, horses, barns: known ? c.barns : [...c.barns, { id: i.barnId!, name: i.barn ?? "Its barn", people: i.people }] };
}

const STATUS = { open: null, done: "Done", skipped: "Skipped", removed: "Removed" } as const;

const JOIN = { en: { allDay: "all day", until: "until", to: "to" }, es: { allDay: "todo el día", until: "hasta el", to: "a" } } as const;

function whenWords(i: ItemDetail, tz: string, today: string, lang: Lang) {
  const w = JOIN[lang], locale = dateLocale(lang);
  const day = ymdIn(i.at, tz), last = lastDay(i.at, i.endsAt, tz);
  const from = i.allDay ? w.allDay : timeIn(i.at, tz);
  const until = last !== day ? ` ${w.until} ${dayTitle(last, locale)}${i.allDay || !i.endsAt ? "" : `, ${timeIn(i.endsAt, tz)}`}` : i.endsAt && i.endsAt !== i.at && !i.allDay ? ` ${w.to} ${timeIn(i.endsAt, tz)}` : "";
  return `${dayTitle(day, locale)}${day.slice(0, "YYYY".length) === today.slice(0, "YYYY".length) ? "" : `, ${day.slice(0, "YYYY".length)}`}, ${from}${until}`;
}

export async function ItemPage({ params, searchParams, saveMareCheck }: Props & Saves) {
  if (!(await todayOn())) return <TodayGate>{null}</TodayGate>;
  const [{ id }, { at }] = await Promise.all([params, searchParams]);
  const [{ item: i, failed }, choices, rules, tz, lang] = await Promise.all([loadItem(id, at ?? null), formChoices(), loadDaysheetRules(), getTz(), getLang()]);
  if (failed) return <ErrorState title="This date didn't load." body={<>It may be a weak signal. <Link href={itemHref(id, at)}>Try again</Link>.</>} />;
  if (!i) notFound();
  const locale = dateLocale(lang);
  const today = todayIn(tz), day = ymdIn(i.at, tz), repeats = i.repeat.freq !== "none";
  const late = i.status === "open" && lastDay(i.at, i.endsAt, tz) < today;
  const word = STATUS[i.status];
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <TzCookie current={tz} /><UndoBar />
      <header className="grid gap-3">
        <Link href={`/calendar?view=day&d=${day}`} className="inline-flex min-h-11 items-center gap-1 justify-self-start font-semibold print:hidden"><Icon name="chevronLeft" size={18} />Calendar</Link>
        <div className="flex flex-wrap items-center gap-2"><AreaTag area={areaOf(i.area)} />{word && <Badge tone={i.status === "done" ? "ok" : "neutral"}>{word}</Badge>}</div>
        <h1 className="long-text">{i.title}</h1>
        <p className="text-[17px]">{whenWords(i, tz, today, lang)}{i.status === "open" && <span className={late ? "font-semibold text-error" : "text-muted"}> · {dueWords(day, today, lang)}</span>}{i.moved && <span className="text-muted"> · moved from {shortDate(ymdIn(i.occursAt, tz), today, locale)}</span>}</p>
        {i.status !== "open" && i.doneAt && <p className="text-muted"><span>{word}</span>{i.doneBy && <> <span>by</span> {i.doneBy}</>}, {shortDate(ymdIn(i.doneAt, tz), today, locale)} at {timeIn(i.doneAt, tz)}{i.note ? `. ${i.note}` : ""}</p>}
      </header>
      <ItemBar id={i.id} at={i.occursAt} title={i.title} status={i.status} replaced={i.replaced} canDo={i.canDo} canChange={i.canChange} repeats={repeats} today={today} day={day} time={i.allDay ? "" : clockIn(i.at, tz)}
        horses={i.horses} logs={Boolean(i.recordKind) && i.horses.length > 0} nextOn={i.usualNext} start={valuesOf(i, tz)} choices={withCurrent(choices, i)} alertsMax={rules.alertsMax} />
      {i.missed > 1 && i.canDo && (
        <div className="flex flex-wrap items-center gap-3 rounded-[16px] border border-gold-line bg-gold-soft p-4 print:hidden">
          <p className="min-w-0 flex-1 basis-60">Missed {i.missed} times and still open. Clear them if you&apos;ve moved on.</p>
          <ClearMissedButton id={i.id} at={i.occursAt} title={i.title} />
        </div>
      )}
      <ItemFacts i={i} today={today} tz={tz} locale={locale} />
      {i.area === "breeding" && i.horses.length > 0 && <Suspense fallback={null}><MareChecks horses={i.horses} save={saveMareCheck} /></Suspense>}
      <section aria-labelledby="h-history" className="grid gap-2"><h2 id="h-history">History</h2><ItemHistory rows={i.history} today={today} tz={tz} locale={locale} /></section>
    </div>
  );
}
