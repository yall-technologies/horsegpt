import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { reportLines } from "../domain/evening-report";
import { requireAdmin } from "../server/admin";
import { eveningReports } from "../server/watch";
import { NotOnYet, Section, day } from "./bits";
import { EveningReportLines } from "./evening-report-card";

export const eveningReportMetadata: Metadata = { title: "Evening report" };

export async function EveningReport({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  await requireAdmin();
  const [{ day: asked }, res] = await Promise.all([searchParams, eveningReports()]);
  const at = asked ? res.rows.findIndex((r) => r.report_day === asked) : 0;
  const shown = res.rows[at];
  const before = shown ? res.rows[at + 1] : undefined;
  const parts = shown ? reportLines(shown.body, before?.body, day(before?.report_day)) : null;
  return (
    <>
      <PageHeader title="Evening report" sub="What happened in the day, and what was still waiting when it was written." />
      {res.state === "error" ? <ErrorState title="The report didn't load" body="Reload the page to try again." />
        : res.state === "missing" ? <NotOnYet what="The evening report" />
        : res.rows.length === 0 ? <EmptyState icon="clock" title="No report yet" body="A report is written each evening by the timed job once that is switched on." />
        : (
          <>
            {!shown || !parts ? <EmptyState icon="clock" title="No report for that day" body="Pick a day from the list below." />
              : (
                <>
                  <Section id="day" title={`Report for ${day(shown.report_day)}`} sub={before ? undefined : "There is no earlier report to compare with."}>
                    <EveningReportLines lines={parts.day} />
                  </Section>
                  {parts.waiting.length > 0 && <Section id="waiting" title="Waiting that evening"><EveningReportLines lines={parts.waiting} /></Section>}
                </>
              )}
            <Section id="days" title="All reports">
              <ul className="grid gap-2">
                {res.rows.map((r) => (
                  <li key={r.report_day}>
                    <Link href={`/admin/evening?day=${r.report_day}`} aria-current={r.report_day === shown?.report_day ? "page" : undefined}
                      className="flex min-h-12 items-center rounded-[12px] border border-line bg-card px-4 font-semibold">
                      {day(r.report_day)}{r.report_day === shown?.report_day ? " (showing)" : ""}
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          </>
        )}
    </>
  );
}
