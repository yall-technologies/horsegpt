import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddItem, UndoBar } from "@features/today-reminders";
import { formChoices, loadDaysheetRules, newValues } from "@features/today-reminders/server";
import { healthLists } from "@features/horse-health/server";
import { AddRecordForm } from "@/components/care/add-record-form";
import { AreaHelper } from "@/components/care/area-helper";
import { AreaTile } from "@/components/care/area-icon";
import { SuggestionsBox, type SuggestionRow } from "@/components/areas/suggestions-box";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { DueList } from "@/components/care/due-list";
import { Sheet } from "@/components/care/sheet";
import { TzCookie } from "@/components/care/tz-cookie";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { Icon } from "@core/ui/icons";
import { AREA_BY_SLUG, isAreaSlug } from "@/lib/areas";
import { longDate } from "@/lib/care-dates";
import { kindLabel, kindsForArea } from "@/lib/care-kinds";
import { careContext } from "@/lib/data/context";
import { chatHref, pickPrompts } from "@features/chat-ai";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return { title: isAreaSlug(slug) ? AREA_BY_SLUG[slug].name : "Area" };
}

const ROWS = 100;
const SHORTCUTS: Partial<Record<string, { label: string; href: string }>> = {
  horses: { label: "Open your horses", href: "/horses" },
  calendar: { label: "Open the calendar", href: "/calendar" },
  health: { label: "Health and schedule by horse", href: "/care" },
  vaccines: { label: "Shots by horse", href: "/care" },
};

// Things an area's blurb mentions that are not built yet. Shown plainly instead of promised.
const NOT_BUILT: Partial<Record<string, string>> = {
  training: "GPS trail ride tracking",
  money: "Invoices, online payments and the QuickBooks or Xero link",
  travel: "Trip packing lists",
};

// One area: its helper, what's coming up, its records, a direct add form, and what it covers.
export default async function AreaPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ all?: string; add?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  if (!isAreaSlug(slug)) notFound();
  const a = AREA_BY_SLUG[slug];
  const [c, choices, rules] = await Promise.all([careContext({ days: 90 }), formChoices(), loadDaysheetRules()]);
  const { today, tz, names } = c;
  const records = c.records.filter((r) => r.area === slug);
  const upcoming = c.items.filter((o) => o.area === slug);
  const prompts = pickPrompts({ area: slug, horses: c.horses, records: c.records, items: c.items, answers: c.answers, today, limit: 6 });
  const horseOpts = c.horses.map((h) => ({ id: h.id, name: names.get(h.id)! }));
  const lists = await healthLists();
  const kinds = kindsForArea(slug, lists.kinds);
  const shortcut = SHORTCUTS[slug];
  const sug = await loadRows<SuggestionRow>((await supabaseServer()).rpc("area_suggestion_list", { p_area: slug }));
  const shown = sp.all === "1" ? records : records.slice(0, ROWS);

  return (
    <>
      <TzCookie current={tz} /><UndoBar />
      <p className="mb-2"><Link href="/areas" className="inline-flex min-h-11 items-center gap-1"><Icon name="chevronLeft" size={18} />All areas</Link></p>
      <div className="mb-5 flex flex-wrap items-start gap-4">
        <AreaTile area={slug} size={56} />
        <div className="min-w-0 flex-1 basis-64">
          <h1>{a.name}</h1>
          <p className="mt-1 max-w-3xl text-muted">{a.covers}</p>
          {NOT_BUILT[slug] && <p className="mt-1 max-w-3xl text-[15px] text-muted"><b>Not built yet:</b> {NOT_BUILT[slug]}.</p>}
        </div>
        <div className="flex w-full flex-wrap gap-2 md:w-auto">
          <ButtonLink href={chatHref(slug, "", null)} icon="chat" className="max-md:flex-1">{a.askLabel}</ButtonLink>
        </div>
      </div>

      {c.failed && (
        <p role="alert" className="mb-4 flex items-center gap-2 rounded-[12px] border border-error-line bg-error-soft p-3">
          <Icon name="alert" className="text-error" />Some of this area didn&apos;t load. It may be a weak signal. <Link href={`/areas/${slug}`}>Try again</Link>
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-7">
        <div className="lg:col-start-2 lg:row-span-5 lg:row-start-1">
          <div className="lg:sticky lg:top-2"><AreaHelper prompts={prompts} area={slug} today={today} /></div>
        </div>

        <section aria-labelledby="h-up" className="min-w-0 lg:col-start-1 lg:row-start-1">
          <div className="mb-2.5 flex flex-wrap items-center gap-3">
            <h2 id="h-up" className="flex-1">Coming up</h2>
            <AddItem label="Add to calendar" variant="secondary" start={newValues({ date: today, area: slug }, rules)} choices={choices} alertsMax={rules.alertsMax} />
          </div>
          {upcoming.length ? (
            <DueList items={upcoming} names={names} tz={tz} today={today} mode="day" label={`Coming up in ${a.name}`} max={30} />
          ) : (
            <div className="rounded-[16px] border border-line bg-card p-4">
              <p className="font-semibold">Nothing on the calendar for {a.short.toLowerCase()} in the next 90 days.</p>
              <p className="mt-1 text-[16px] text-muted md:text-[15px]">What usually goes on it: {a.goesOnCalendar.join("; ")}.</p>
            </div>
          )}
        </section>

        <section aria-labelledby="h-rec" className="min-w-0 lg:col-start-1 lg:row-start-2" id="add">
          <div className="mb-2.5 flex flex-wrap items-center gap-3">
            <h2 id="h-rec" className="flex-1">Records</h2>
            <Sheet label="Add a record" title={`Add a record: ${a.short}`} startOpen={Boolean(sp.add)}>
              <AddRecordForm horses={horseOpts} kinds={kinds} area={slug} today={today} defaultKind={sp.add} spots={lists.bodySpots} ranges={lists.vitals} />
            </Sheet>
          </div>
          {records.length === 0 ? (
            <EmptyState icon="plus" title={`No ${a.short.toLowerCase()} records yet`}
              body={<>Add one with <b>Add a record</b>, or answer the helper&apos;s question and it saves for you.</>}>
              {shortcut && <ButtonLink href={shortcut.href}>{shortcut.label}</ButtonLink>}
            </EmptyState>
          ) : (
            <>
              <ul className="overflow-hidden rounded-[16px] border border-line bg-card">
                {shown.map((r) => (
                  <li key={r.id} className="grid gap-1 border-b border-line px-4 py-3 last:border-b-0 md:grid-cols-[140px_1fr] md:gap-4">
                    <p className="num text-[16px] text-muted md:text-[15px]">{longDate(r.date)}{r.details.approx ? " (about)" : ""}</p>
                    <div className="min-w-0">
                      <p className="font-semibold long-text">{r.title || kindLabel(r.kind)}</p>
                      <p className="text-[16px] text-muted md:text-[15px] long-text">
                        {r.animalId ? <Link href={`/care/${r.animalId}`} className="inline-flex min-h-11 items-center">{names.get(r.animalId) ?? "A horse no longer on your list"}</Link> : "All horses"}
                        {[r.details.product !== r.title ? r.details.product : null, r.details.amount, r.details.dose, r.details.result, r.details.givenBy, r.details.findings, r.cost != null ? `$${r.cost.toFixed(2)}` : null].filter(Boolean).map((x) => ` · ${x}`).join("")}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
              {records.length > ROWS && sp.all !== "1" && <p className="mt-2"><Link href={`/areas/${slug}?all=1`} className="inline-flex min-h-11 items-center">Show all {records.length} records</Link></p>}
            </>
          )}
          {shortcut && records.length > 0 && <p className="mt-3"><Link href={shortcut.href} className="inline-flex min-h-11 items-center">{shortcut.label}</Link></p>}
        </section>

        <section aria-labelledby="h-cal" className="min-w-0 lg:col-start-1 lg:row-start-3">
          <h2 id="h-cal" className="mb-2.5">What goes on the calendar</h2>
          <ul className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
            {a.goesOnCalendar.map((g) => <li key={g} className="flex items-start gap-2.5"><Icon name="calendar" className="mt-0.5 text-muted" /><span>{g}</span></li>)}
          </ul>
        </section>

        <div className="lg:col-start-1 lg:row-start-5"><SuggestionsBox area={slug} areaName={a.name} rows={sug.rows} state={sug.state} /></div>

        <section aria-labelledby="h-feat" className="min-w-0 lg:col-start-1 lg:row-start-4">
          <h2 id="h-feat" className="mb-1">What this area covers</h2>
          <p className="mb-2.5 text-[16px] text-muted md:text-[15px]">From the feature lists of horse apps and websites. Counts are rough.</p>
          <ul className="overflow-hidden rounded-[16px] border border-line bg-card">
            {a.features.map((f) => (
              <li key={f.feature} className="flex flex-wrap items-baseline gap-x-3 border-b border-line px-4 py-3 last:border-b-0">
                <span className="flex-1 font-semibold">{f.feature}</span>
                <span className="num text-[16px] text-muted md:text-[14.5px]">{f.products} apps and sites</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
