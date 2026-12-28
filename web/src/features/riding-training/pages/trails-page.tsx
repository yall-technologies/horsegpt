import type { Metadata } from "next";
import { Card } from "@core/ui/card";
import { ConfirmButton } from "@core/ui/confirm-button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { longDate } from "@/lib/care-dates";
import { deleteReportAction } from "../actions/delete-report";
import { NearestList } from "../components/places/nearest";
import { ReportForm } from "../components/places/report-form";
import { SwitchedOff } from "../components/places/switched-off";
import { rideList } from "../data/lists";
import { loadRideRules } from "../data/load-rules";
import { listSavedRoutes } from "../data/saved-routes";
import { listReports, type TrailReport } from "../data/trail-reports";
import { mapsLink } from "../domain/ride-core";

export const trailsMetadata: Metadata = { title: "Trail reports" };

type Word = { label: string; warn: boolean };

function ReportCard({ report, word }: { report: TrailReport; word: (key: string) => Word }) {
  return (
    <Card className="grid gap-2">
      <h3 className="long-text">{report.place}</h3>
      <ul className="flex flex-wrap gap-2" aria-label="What was found">
        {report.words.map((k) => (
          <li key={k} className={`flex items-center gap-1.5 rounded-[10px] border px-2 py-1 ${word(k).warn ? "border-gold-line bg-gold-soft font-semibold" : "border-line bg-side"}`}>
            {word(k).warn && <Icon name="alert" size={16} />}{word(k).warn ? `Warning: ${word(k).label}` : word(k).label}
          </li>
        ))}
      </ul>
      {report.note && <p className="long-text">{report.note}</p>}
      <p className="text-muted">Seen {longDate(report.seen_on)}</p>
      <a href={mapsLink(report.lat, report.lng)} target="_blank" rel="noopener noreferrer" className="min-h-12 justify-self-start py-3">Open in maps</a>
      {report.mine && (
        <form action={deleteReportAction}>
          <input type="hidden" name="reportId" value={report.id} />
          <ConfirmButton label="Remove my report" confirmLabel="Tap again to remove" className="btn btn-secondary" />
        </form>
      )}
    </Card>
  );
}

export async function TrailsPage() {
  const rules = await loadRideRules();
  if (!rules.on.trailReports) return <SwitchedOff title="Trail reports" />;
  const [reports, words, routes] = await Promise.all([listReports(rules.trailReportDays), rideList("trail_word"), listSavedRoutes()]);
  const byKey = new Map(words.rows.map((w) => [w.key, { label: w.label, warn: w.detail.warn === true }]));
  const word = (k: string) => byKey.get(k) ?? { label: "Something else", warn: false };
  return (
    <>
      <PageHeader title="Trail reports" sub={`What riders found in the last ${rules.trailReportDays} days. Members can see your report.`} />
      {reports.failed ? (
        <ErrorState title="Trail reports didn't load." body="Reload the page to try again." />
      ) : !reports.rows.length ? (
        <EmptyState icon="flag" title="No reports right now" body="Found mud, high water or a downed tree? Tell other riders below." />
      ) : (
        <NearestList label="Trail reports" items={reports.rows.map((r) => ({ id: r.id, lat: r.lat, lng: r.lng, node: <ReportCard report={r} word={word} /> }))} />
      )}
      <Card className="mt-5 grid gap-3">
        <h2>File a report</h2>
        <ReportForm words={words.rows.map((w) => ({ key: w.key, label: w.label, warn: w.detail.warn === true }))}
          routes={routes.rows.filter((r) => r.mine).map((r) => ({ id: r.id, name: r.name }))} />
      </Card>
    </>
  );
}
