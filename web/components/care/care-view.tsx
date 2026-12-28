import Link from "next/link";
import { AREA_BY_SLUG } from "@/lib/areas";
import { dueWords, longDate, shortDate } from "@/lib/care-dates";
import { CARE_TABS, kindLabel, kindsForTab, type CareTab } from "@/lib/care-kinds";
import { callName, type Horse } from "@/lib/data/care";
import type { Occurrence } from "@/lib/data/calendar";
import { careContext } from "@/lib/data/context";
import { pickPrompts } from "@features/chat-ai";
import { NO_FILTER, findRecords, isFiltering, type RecordFilter } from "@features/horse-health";
import { RecordFinder, RecordLinks, RecordList, ShotTable, healthLists, healthNumbers, viewerOf } from "@features/horse-health/server";
import { cx } from "@core/ui/cx";
import { EmptyState } from "@core/ui/empty-state";
import { Icon } from "@core/ui/icons";
import { AreaTag } from "./area-icon";
import { AreaHelper } from "./area-helper";
import { UndoBar } from "@features/today-reminders";
import { DueList } from "./due-list";
import { AddRecordSheet } from "./add-record-sheet";
import { TzCookie } from "./tz-cookie";

const ROWS = 100;

// A horse's health and schedule: tabs (Vet, Vaccines, Deworming, Farrier, Dental, Feed, Files), what's due next,
// the records, the timeline across all areas, a direct add form, and the area's helper asking questions.
// Standalone so the horse page can mount it: <CareView horse={...} tab="vaccines" basePath="/horses/ID/health" />.
export async function CareView({ horse, tab, basePath, add, year, all, filter = NO_FILTER }: {
  horse: Horse; tab: CareTab; basePath: string; add?: string | null; year?: string | null; all?: boolean; filter?: RecordFilter;
}) {
  const [c, lists, numbers, viewer] = await Promise.all([careContext({ horseId: horse.id }), healthLists(), healthNumbers(), viewerOf(horse.id)]);
  const { today, tz, names } = c;
  const meta = CARE_TABS.find((t) => t.key === tab)!;
  const name = callName(horse);
  const kinds = kindsForTab(tab, lists.kinds);
  const kindKeys = new Set(kinds.map((k) => k.key));
  const tabRecords = tab === "files" ? c.records.filter((r) => r.kind === "document" || r.details.fileName) : c.records.filter((r) => kindKeys.has(r.kind));
  const searching = isFiltering(filter);
  const listed = searching ? findRecords(c.records, filter, (k) => kindLabel(k, lists.kinds)) : tabRecords;
  // An item for several horses shows on each of their pages, not just the first horse picked.
  const due = c.items.filter((o) => o.next && (o.animalIds.length ? o.animalIds.includes(horse.id) : o.animalId === horse.id));
  const nextDue = due.slice(0, 4);
  const prompts = pickPrompts({ area: meta.area, horses: c.horses, records: c.records, items: c.items, answers: c.answers, today, horseId: horse.id, limit: 6 });
  const allPrompts = prompts.length ? prompts : pickPrompts({ horses: c.horses, records: c.records, items: c.items, answers: c.answers, today, horseId: horse.id, limit: 6 });
  const href = (q: Record<string, string | undefined>) => `${basePath}?${new URLSearchParams(Object.entries({ tab, ...q }).filter(([, v]) => v) as [string, string][])}`;
  const years = [...new Set(c.records.map((r) => r.date.slice(0, 4)))].sort().reverse();
  const shownYear = year && years.includes(year) ? year : years[0];
  const timeline = c.records.filter((r) => r.date.startsWith(shownYear ?? "----"));
  const horseOpt = c.horses.map((h) => ({ id: h.id, name: names.get(h.id)! }));
  const details = [horse.barnName && horse.barnName !== horse.name ? horse.name : null, horse.breed, horse.color, horse.foalYear ? `foaled ${horse.foalYear}` : null].filter(Boolean);

  return (
    <>
      <TzCookie current={tz} /><UndoBar />
      <div className="mb-4 mt-1 flex flex-wrap items-start gap-x-4 gap-y-3">
        <span aria-hidden="true" className="grid h-[72px] w-[72px] shrink-0 place-items-center rounded-[14px] border-2 border-dashed border-gold-line bg-card text-muted md:h-24 md:w-24">
          <Icon name="horse" size={28} />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="long-text">{name}</h1>
          {details.length > 0 && <p className="mt-0.5 text-[15px] text-muted long-text md:text-base">{details.join(" · ")}</p>}
          {horse.registryRef && <p className="mt-1 flex items-center gap-1.5 text-[14.5px] text-muted"><Icon name="file" size={16} />Registry data</p>}
        </div>
        <div id="add" className="w-full md:w-auto">
          <AddRecordSheet label="Add a record" buttonClassName="max-md:w-full" title={`Add a record for ${name}`} variant="secondary" startOpen={Boolean(add)}
            form={{ horses: horseOpt, kinds: kinds.length ? kinds : kindsForTab("vet", lists.kinds), spots: lists.bodySpots, ranges: lists.vitals, area: meta.area, defaultHorse: horse.id, defaultKind: add, today }} />
        </div>
      </div>

      <nav aria-label={`${name}'s care`} className="-mx-4 mb-5 overflow-x-auto px-4 md:mx-0 md:px-0">
        <ul className="flex min-w-max gap-2">
          {CARE_TABS.map((t) => (
            <li key={t.key}>
              <Link href={`${basePath}?tab=${t.key}`} aria-current={t.key === tab ? "page" : undefined}
                className={cx("inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] px-4 text-[16px] font-semibold no-underline",
                  t.key === tab ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink")}>
                {t.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {c.failed && (
        <p role="alert" className="mb-5 flex items-center gap-2 rounded-[12px] border border-error-line bg-error-soft p-3">
          <Icon name="alert" className="text-error" />Some records didn&apos;t load. It may be a weak signal. <Link href={href({})}>Try again</Link>
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-7">
        <div className="lg:col-start-2 lg:row-span-4 lg:row-start-1">
          <div className="lg:sticky lg:top-2">
            <AreaHelper prompts={allPrompts} area={meta.area} today={today} />
          </div>
        </div>

        <section aria-labelledby="h-next" className="min-w-0 lg:col-start-1 lg:row-start-1">
          <h2 id="h-next" className="mb-2.5">Next due</h2>
          {nextDue.length ? (
            <ul className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {nextDue.map((o) => <NextCard key={`${o.id}:${o.occursAt}`} o={o} today={today} />)}
            </ul>
          ) : (
            <p className="rounded-[16px] border border-line bg-card p-4 text-muted">Nothing on the calendar for {name}. When you save a shot or a farrier visit, the next one shows up here.</p>
          )}
        </section>

        <section aria-labelledby="h-records" className="min-w-0 lg:col-start-1 lg:row-start-2">
          <div className="mb-2.5 flex flex-wrap items-center gap-3">
            <h2 id="h-records" className="flex-1">{searching ? "What the search found" : meta.table}</h2>
          </div>
          <RecordFinder basePath={basePath} tab={tab} filter={filter} kinds={lists.kinds} />
          {searching && !listed.length ? (
            <EmptyState icon="search" title="No record matches" body="Try fewer words, or clear the dates." />
          ) : listed.length === 0 ? (
            <EmptyState icon="plus" title={`No ${meta.label.toLowerCase()} records for ${name} yet`}
              body={<>Add one with <b>Add a record</b>, or answer the {AREA_BY_SLUG[meta.area].helperName.toLowerCase()}&apos;s question and it saves for you.</>} />
          ) : (
            <div className="grid gap-4">
              {tab === "vaccines" && !searching && <ShotTable records={tabRecords} due={due} today={today} kinds={lists.kinds} numbers={numbers} />}
              <RecordList records={all ? listed : listed.slice(0, ROWS)} lists={lists} viewer={viewer} today={today} />
            </div>
          )}
          {listed.length > ROWS && !all && <p className="mt-2"><Link href={href({ all: "1", q: filter.words, kind: filter.kind, from: filter.from, to: filter.to })}>Show all {listed.length} records</Link></p>}
          <RecordLinks animalId={horse.id} name={name} />
        </section>

        {due.length > 4 && (
          <section aria-labelledby="h-coming" className="min-w-0 lg:col-start-1 lg:row-start-3">
            <h2 id="h-coming" className="mb-2.5">Coming up for {name}</h2>
            <DueList items={due.slice(4, 30)} names={names} tz={tz} today={today} mode="day" label={`Coming up for ${name}`} max={26} />
          </section>
        )}

        <section aria-labelledby="h-timeline" className="min-w-0 lg:col-start-1 lg:row-start-4">
          <h2 id="h-timeline" className="mb-2.5">Timeline, all areas</h2>
          {years.length > 1 && (
            <nav aria-label="Timeline year" className="mb-3 flex flex-wrap gap-2">
              {years.map((y) => (
                <Link key={y} href={href({ year: y })} aria-current={y === shownYear ? "true" : undefined}
                  className={cx("inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] px-4 font-semibold no-underline num",
                    y === shownYear ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink")}>{y}</Link>
              ))}
            </nav>
          )}
          {timeline.length ? (
            <ol className="grid gap-0 border-l-2 border-line pl-4">
              {timeline.slice(0, all ? undefined : ROWS).map((r) => (
                <li key={r.id} className="relative pb-4">
                  <span aria-hidden="true" className="absolute -left-[23px] top-2 h-3 w-3 rounded-full border-2 border-card bg-muted" />
                  <p className="num text-[14.5px] text-muted">{longDate(r.date)}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2"><AreaTag area={r.area} /><span className="font-semibold long-text">{r.title || kindLabel(r.kind, lists.kinds)}</span></div>
                  {r.details.findings && <p className="mt-1 text-[15px] text-muted long-text">{r.details.findings}</p>}
                </li>
              ))}
            </ol>
          ) : (
            <p className="rounded-[16px] border border-line bg-card p-4 text-muted">Nothing on {name}&apos;s timeline yet.</p>
          )}
          {timeline.length > ROWS && !all && <p><Link href={href({ year: shownYear, all: "1" })}>Show all {timeline.length} from {shownYear}</Link></p>}
        </section>
      </div>
    </>
  );
}

function NextCard({ o, today }: { o: Occurrence; today: string }) {
  const overdue = o.on < today;
  return (
    <li className="grid content-start gap-1.5 rounded-[16px] border border-line bg-card p-3.5">
      <AreaTag area={o.area} className="justify-self-start" />
      <p className="font-bold leading-snug long-text">{o.title.replace(/\s+due$/i, "")}</p>
      <p className="num text-[15px] text-muted">{shortDate(o.on, today)}</p>
      <p className={cx("flex items-center gap-1.5 text-[15px] font-semibold", overdue ? "text-error" : o.on <= today ? "text-error" : "text-ink")}>
        <Icon name={overdue || o.on === today ? "alert" : "clock"} size={17} className={overdue || o.on === today ? "" : "text-gold-ink"} />{dueWords(o.on, today)}
      </p>
    </li>
  );
}
