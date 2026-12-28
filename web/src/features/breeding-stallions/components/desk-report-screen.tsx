import Link from "next/link";
import { Section } from "@/components/breeding/bits";
import { Field, Select } from "@/components/care/fields";
import { PrintButton } from "@/components/riding/print-button";
import { PrintStyles } from "@/components/tools/print-styles";
import { todayIn } from "@/lib/care-dates";
import { getStallion } from "@/lib/data/breeding";
import { getTz } from "@core/config/tz";
import { Button } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { REPORT_LAYOUTS, reportLayout, reportLines } from "../domain/breeding-report";
import { loadReport } from "../services/load-report";
import { regNumbers } from "../services/reg-numbers";
import { seasonSum } from "../domain/season-sum";
import { DeskImportForm } from "./desk-import-form";
import { DeskReportLines } from "./desk-report-lines";
import { DeskReportSum } from "./desk-report-sum";
import { yearOf } from "../domain/year-of";

/** A season in numbers, the registry's breeding report, and reading one in. */
export async function DeskReportScreen({ animalId, year: asked, layout: wanted }: { animalId: string; year?: string; layout?: string }) {
  const thisYear = yearOf(todayIn(await getTz()));
  const s = await getStallion(animalId);
  if (s.state === "error") return <div className="mx-auto mt-4 max-w-[900px]"><ErrorState title="This report didn't load" body="Nothing is lost. Try again in a minute." /></div>;
  if (!s.horse) return <EmptyState className="mx-auto mt-4 max-w-[900px]" icon="horse" title="Not one of your stallions" body="Only his owner, manager or standing farm sees this report." action={{ label: "Back to breeding", href: "/breeding" }} />;
  const all = await loadReport(s.horse.id);
  const years = [...new Set([thisYear, ...all.rows.map((b) => b.season_year)])].sort((a, b) => b - a);
  const year = years.find((y) => String(y) === asked) ?? thisYear;
  const season = all.rows.filter((b) => b.season_year === year);
  const number = all.rows[0] ? (await regNumbers([all.rows[0].id])).get(all.rows[0].id)?.stallion : null;
  const layout = reportLayout(wanted);
  const lines = reportLines(season);

  return (
    <div className="mx-auto grid max-w-[900px] grid-cols-[minmax(0,1fr)] gap-6">
      <PrintStyles />
      <p><Link href={`/breeding/stallion/${s.horse.id}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />His page</Link></p>
      <PageHeader title="Season report" sub={`${s.horse.name}, ${year} season`} />
      <form method="get" className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
        <Field label="Season" htmlFor="rp-year"><Select key={year} id="rp-year" name="year" defaultValue={year}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</Select></Field>
        <Field label="Columns" htmlFor="rp-layout"><Select key={layout.key} id="rp-layout" name="layout" defaultValue={layout.key}>{REPORT_LAYOUTS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}</Select></Field>
        <Button type="submit">Show</Button>
      </form>
      {all.state === "error" ? <ErrorState title="His breedings can't be read right now" body="Nothing is lost. Try again in a minute." /> : (
        <div data-print className="grid grid-cols-[minmax(0,1fr)] gap-6">
          <p className="hidden font-semibold print:block">{s.horse.name}{number ? ` (${number})` : ""}, {year} stallion breeding report</p>
          <Section id="sum-h" title="The season"><DeskReportSum sum={seasonSum(season)} /></Section>
          <Section id="rep-h" title="Breeding report" sub="Check your registry's own form and due date; this gives you every line to copy or attach.">
            {!lines.length ? <EmptyState icon="heart" title={`No mares bred in ${year}`} body="Add breeding dates to his bookings, or add a report below." />
              : <DeskReportLines lines={lines} layout={layout} />}
          </Section>
        </div>
      )}
      {lines.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <PrintButton />
          <a href={`/breeding/stallion/${s.horse.id}/report/download?year=${year}&layout=${layout.key}`} download className="btn btn-secondary min-h-12">Download for a spreadsheet</a>
        </div>
      )}
      <Section id="up-h" title="Add a breeding report" sub="Bring in mares you wrote down elsewhere. Nothing is saved until you say so.">
        <DeskImportForm stallion={s.horse.id} year={year} />
      </Section>
    </div>
  );
}
