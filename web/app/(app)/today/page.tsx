import type { Metadata } from "next";
import Link from "next/link";
import { AreaHelper } from "@/components/care/area-helper";
import { DueList, HorseStatus } from "@/components/care/due-list";
import { QuickAdd } from "@/components/care/quick-add";
import { MeToday } from "@/components/today/me-today";
import { RoundsToday } from "@/components/barn/rounds-today";
import { QuickLogBox } from "@/components/quick-log/quick-log-box";
import { RidingToday } from "@/components/riding/today-cards";
import { TzCookie } from "@/components/care/tz-cookie";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icons";
import { addDays, dayTitle, dueWords, shortDate } from "@/lib/care-dates";
import { getMyBarn } from "@/lib/data/care";
import { careContext } from "@/lib/data/context";
import { pickPrompts } from "@/lib/helper-pick";
import { getLang } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n";

export const metadata: Metadata = { title: "Today" };

const HORSES_SHOWN = 12;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default async function TodayPage() {
  const [c, barn, lang] = await Promise.all([careContext({ days: 30 }), getMyBarn(), getLang()]);
  const t = makeT(lang);
  const locale = lang === "es" ? "es-US" : undefined;
  const { today, tz, horses, names, items } = c;
  const weekEnd = addDays(today, 7);
  // My own items (no horse, kind "personal") show in the Me section, not in the barn lists.
  const mine = items.filter((o) => o.kind === "personal");
  const barnItems = items.filter((o) => o.kind !== "personal");
  const overdue = barnItems.filter((o) => o.on < today);
  const dueToday = barnItems.filter((o) => o.on === today);
  const thisWeek = barnItems.filter((o) => o.on > today && o.on <= weekEnd);
  const later = barnItems.find((o) => o.on > weekEnd) ?? null;
  const prompts = pickPrompts({ horses, records: c.records, items, answers: c.answers, today, limit: 5 });
  const horseOptions = horses.map((h) => ({ id: h.id, name: names.get(h.id)! }));
  const nextFor = (id: string) => items.find((o) => o.animalId === id) ?? null;

  return (
    <>
      <TzCookie current={tz} />
      <div className="mb-5 mt-1 flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <h1 className="long-text">{barn ? t("today.at", { barn: barn.name }) : t("today.title")}</h1>
          <p className="mt-1 text-[15px] text-muted md:text-base">{cap(dayTitle(today, locale))}{horses.length > 0 && <> · {horses.length} {horses.length === 1 ? t("today.horse") : t("today.horses")}</>}</p>
        </div>
        <div className="w-full md:w-auto"><QuickAdd horses={horseOptions} today={today} buttonClassName="max-md:w-full" /></div>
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

      <MeToday today={today} tz={tz} mine={mine} />
      <RidingToday today={today} />
      <RoundsToday today={today} />

      {c.failed && horses.length === 0 ? null : horses.length === 0 ? (
        <EmptyState icon="horse" title={t("today.firstHorse")}
          body={t("today.firstHorseBody")}
          action={{ label: t("today.addHorse"), href: "/horses" }} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-7">
          <div className="grid content-start gap-6">
            {prompts.length > 0 && <AreaHelper variant="card" prompts={prompts} area={null} today={today} />}

            {overdue.length > 0 && (
              <section aria-labelledby="h-overdue">
                <h2 id="h-overdue" className="mb-2.5 flex items-center gap-2"><Icon name="alert" className="text-error" />{t("today.overdue")}</h2>
                <DueList items={overdue} names={names} tz={tz} today={today} mode="day" label="Overdue" />
              </section>
            )}

            <section aria-labelledby="h-today">
              <h2 id="h-today" className="mb-2.5">{t("today.dueToday")}</h2>
              {dueToday.length ? (
                <DueList items={dueToday} names={names} tz={tz} today={today} mode="time" label="Due today" />
              ) : (
                <div className="rounded-[16px] border border-line bg-card p-4">
                  <p className="font-semibold">{t("today.nothingToday")}</p>
                  <p className="text-[15px] text-muted">
                    {thisWeek[0] ? t("today.next", { title: thisWeek[0].title, when: dueWords(thisWeek[0].on, today, lang).toLowerCase() })
                      : later ? t("today.next", { title: later.title, when: shortDate(later.on, today, locale) })
                      : t("today.addSomething")}
                  </p>
                </div>
              )}
            </section>

            <section aria-labelledby="h-week">
              <h2 id="h-week" className="mb-2.5">{t("today.thisWeek")}</h2>
              {thisWeek.length ? (
                <DueList items={thisWeek} names={names} tz={tz} today={today} mode="day" label="This week" />
              ) : (
                <p className="rounded-[16px] border border-line bg-card p-4 text-muted">{t("today.nothingWeek")} <Link href="/calendar">{t("today.openCalendar")}</Link> {t("today.toSeeFurther")}</p>
              )}
            </section>
          </div>

          <section aria-labelledby="h-horses" className="content-start">
            <div className="mb-2.5 flex items-center gap-3">
              <h2 id="h-horses" className="flex-1">{t("today.horsesHeading")}</h2>
              <ButtonLink href="/horses" size="sm">{t("today.seeAll")}</ButtonLink>
            </div>
            <ul className="overflow-hidden rounded-[16px] border border-line bg-card">
              {horses.slice(0, HORSES_SHOWN).map((h) => (
                <li key={h.id} className="border-b border-line last:border-b-0">
                  <Link href={`/care/${h.id}`} className="flex gap-3.5 px-4 py-3.5 text-ink no-underline hover:bg-side hover:text-ink">
                    <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-[12px] border border-dashed border-line text-muted">
                      <Icon name="horse" size={22} />
                    </span>
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <span className="font-bold long-text">{names.get(h.id)}</span>
                      <span className="text-[15px] text-muted long-text">
                        {[h.barnName && h.barnName !== h.name ? h.name : null, h.breed, h.color, h.foalYear].filter(Boolean).join(" · ") || t("today.noDetails")}
                      </span>
                      <HorseStatus next={nextFor(h.id)} today={today} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {horses.length > HORSES_SHOWN && <p className="mt-2"><Link href="/care">{t("today.seeAllN", { n: horses.length })}</Link></p>}
          </section>
        </div>
      )}
    </>
  );
}
