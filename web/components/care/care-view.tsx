import Link from "next/link";
import { AREA_BY_SLUG } from "@/lib/areas";
import { dueTone, dueWords, longDate, shortDate } from "@/lib/care-dates";
import { CARE_TABS, kindLabel, kindOf, kindsForTab, type CareTab } from "@/lib/care-kinds";
import { callName, type CareRecord, type Horse } from "@/lib/data/care";
import type { Occurrence } from "@/lib/data/calendar";
import { careContext } from "@/lib/data/context";
import { pickPrompts } from "@features/chat-ai";
import { Badge } from "@core/ui/badge";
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
export async function CareView({ horse, tab, basePath, add, year, all }: {
  horse: Horse; tab: CareTab; basePath: string; add?: string | null; year?: string | null; all?: boolean;
}) {
  const c = await careContext({ horseId: horse.id });
  const { today, tz, names } = c;
  const meta = CARE_TABS.find((t) => t.key === tab)!;
  const name = callName(horse);
  const kinds = kindsForTab(tab);
  const kindKeys = new Set(kinds.map((k) => k.key));
  const tabRecords = tab === "files" ? c.records.filter((r) => r.kind === "document" || r.details.fileName) : c.records.filter((r) => kindKeys.has(r.kind));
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
            form={{ horses: horseOpt, kinds: kinds.length ? kinds : kindsForTab("vet"), area: meta.area, defaultHorse: horse.id, defaultKind: add, today }} />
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
              {nextDue.map((o) => <NextCard key={`${o.id}:${o.on}`} o={o} today={today} />)}
            </ul>
          ) : (
            <p className="rounded-[16px] border border-line bg-card p-4 text-muted">Nothing on the calendar for {name}. When you save a shot or a farrier visit, the next one shows up here.</p>
          )}
        </section>

        <section aria-labelledby="h-records" className="min-w-0 lg:col-start-1 lg:row-start-2">
          <div className="mb-2.5 flex flex-wrap items-center gap-3">
            <h2 id="h-records" className="flex-1">{meta.table}</h2>
          </div>
          {tabRecords.length === 0 ? (
            <EmptyState icon="plus" title={`No ${meta.label.toLowerCase()} records for ${name} yet`}
              body={<>Add one with <b>Add a record</b>, or answer the {AREA_BY_SLUG[meta.area].helperName.toLowerCase()}&apos;s question and it saves for you.</>} />
          ) : tab === "vaccines" ? (
            <ShotTable records={tabRecords} due={due} today={today} />
          ) : (
            <RecordList records={all ? tabRecords : tabRecords.slice(0, ROWS)} />
          )}
          {tabRecords.length > ROWS && !all && tab !== "vaccines" && <p className="mt-2"><Link href={href({ all: "1" })}>Show all {tabRecords.length} records</Link></p>}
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
                  <div className="mt-1 flex flex-wrap items-center gap-2"><AreaTag area={r.area} /><span className="font-semibold long-text">{r.title || kindLabel(r.kind)}</span></div>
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

function StatusWord({ on, today }: { on: string | null; today: string }) {
  if (!on) return <span className="text-muted">Not scheduled</span>;
  const tone = dueTone(on, today, 30);
  if (tone === "overdue") return <span className="inline-flex items-center gap-1.5 font-semibold text-error"><Icon name="alert" size={18} />Overdue</span>;
  if (tone === "soon") return <span className="inline-flex items-center gap-1.5 font-semibold text-gold-ink"><Icon name="clock" size={18} />Due soon</span>;
  return <span className="inline-flex items-center gap-1.5 font-semibold text-ok"><Icon name="check" size={18} />OK</span>;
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

/** Vaccines tab: the latest of each shot or test, when it was given, when the next is due, and a status word. */
function ShotTable({ records, due, today }: { records: CareRecord[]; due: Occurrence[]; today: string }) {
  const latest = new Map<string, CareRecord>();
  for (const r of records) {
    const k = `${r.kind}:${(r.details.product ?? r.title).toLowerCase()}`;
    if (!latest.has(k)) latest.set(k, r);
  }
  const rows = [...latest.values()].map((r) => {
    const label = r.kind === "vaccine" ? r.details.product ?? r.title : kindLabel(r.kind);
    const next = due.find((o) => o.sourceId === r.id) ?? due.find((o) => o.kind === r.kind && o.title.toLowerCase().startsWith(label.toLowerCase()));
    const nextOn = next?.on ?? null;
    return { r, label, nextOn };
  });
  return (
    <div className="overflow-hidden rounded-[16px] border border-line bg-card">
      <table className="hidden w-full text-left md:table">
        <caption className="sr-only">Vaccines and tests, latest of each</caption>
        <thead className="bg-side text-[14.5px] text-muted">
          <tr><th scope="col" className="px-4 py-3 font-semibold">Shot or test</th><th scope="col" className="px-4 py-3 font-semibold">Last given</th><th scope="col" className="px-4 py-3 font-semibold">Next due</th><th scope="col" className="px-4 py-3 font-semibold">Status</th></tr>
        </thead>
        <tbody>
          {rows.map(({ r, label, nextOn }) => (
            <tr key={r.id} className="border-t border-line">
              <th scope="row" className="px-4 py-3.5 font-semibold long-text">{label}{r.details.approx && <span className="block text-[13.5px] font-normal text-muted">Date is about right</span>}</th>
              <td className="px-4 py-3.5">{longDate(r.date)}</td>
              <td className="px-4 py-3.5">{nextOn ? longDate(nextOn) : "Not set"}</td>
              <td className="px-4 py-3.5"><StatusWord on={nextOn} today={today} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="md:hidden">
        {rows.map(({ r, label, nextOn }) => (
          <li key={r.id} className="grid gap-1 border-b border-line px-4 py-3 last:border-b-0">
            <div className="flex items-center gap-2"><p className="flex-1 font-semibold long-text">{label}</p><StatusWord on={nextOn} today={today} /></div>
            <p className="text-[15px] text-muted">Given {longDate(r.date)}{r.details.approx ? " (about)" : ""} · Next {nextOn ? longDate(nextOn) : "not set"}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RecordList({ records }: { records: CareRecord[] }) {
  return (
    <ul className="overflow-hidden rounded-[16px] border border-line bg-card">
      {records.map((r) => {
        const d = r.details;
        const extra = [d.product && d.product !== r.title ? d.product : null, d.dose, d.amount, d.result, d.lot ? `Lot ${d.lot}` : null, d.givenBy, d.until ? `until ${longDate(d.until)}` : null, r.cost != null ? `$${r.cost.toFixed(2)}` : null].filter(Boolean);
        return (
          <li key={r.id} className="grid gap-1 border-b border-line px-4 py-3 last:border-b-0 md:grid-cols-[150px_1fr] md:gap-4">
            <p className="num text-[15px] text-muted">{longDate(r.date)}{d.approx ? " (about)" : ""}</p>
            <div className="min-w-0">
              <p className="font-semibold long-text">{r.title || kindLabel(r.kind)} {kindOf(r.kind) && r.title !== kindLabel(r.kind) && <Badge className="ml-1 align-middle">{kindLabel(r.kind)}</Badge>}</p>
              {extra.length > 0 && <p className="text-[15px] text-muted long-text">{extra.join(" · ")}</p>}
              {d.findings && <p className="mt-0.5 text-[15px] long-text">{d.findings}</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

