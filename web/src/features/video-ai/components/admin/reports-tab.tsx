import { siteUrl } from "@core/email/send";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { longDate } from "@/lib/care-dates";
import { hiddenRuns, openReports } from "../../data/admin-video";
import { closeReportAction } from "../../actions/admin-report-close";
import { unhideRunAction } from "../../actions/admin-run-unhide";
import { ReasonForm } from "./reason-form";
import { CARD, LoadFailed } from "./parts";

const WHY: Record<string, string> = {
  spam: "Spam", fake: "Fake", harassment: "Harassment", animal_welfare: "Animal welfare", minor: "A child's safety", inappropriate: "Not fit to show", other: "Something else",
};
const URGENT = new Set(["minor", "animal_welfare"]);
const DAY_LENGTH = 10;

export async function ReportsTab() {
  const [{ rows, failed }, hidden, site] = await Promise.all([openReports(), hiddenRuns(), siteUrl()]);
  // Runs open on the members' site. The staff site doesn't show member pages.
  const open = (log: string) => <a href={`${site}/video/${log}`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center justify-self-start font-semibold">Open the run</a>;
  return (
    <div className="grid gap-4">
      {failed ? <LoadFailed /> : !rows.length ? <EmptyState icon="check" title="No open reports" body="A new report of a run shows up here. Urgent ones come first." /> : (
        <ul className="grid gap-3">
          {rows.map((r) => (
            <li key={r.id} className={CARD}>
              <div className="flex flex-wrap items-center gap-2">
                {URGENT.has(r.reason) && <Badge tone="danger">Urgent</Badge>}
                <h2 className="text-[17px]">{WHY[r.reason] ?? r.reason}</h2>
                {r.hidden && <Badge tone="warn">Taken down</Badge>}
              </div>
              <p className="long-text text-[15px]">
                {r.owner_name ?? "A member"}&apos;s run{r.horse_name ? ` on ${r.horse_name}` : ""}. Reported by {r.reporter_name ?? "a member"} on {longDate(r.created_at.slice(0, DAY_LENGTH))}.
                {r.same_run > 1 ? ` ${r.same_run} open reports are about this run. One answer closes them all.` : ""}
              </p>
              {r.note && <p className="long-text rounded-[12px] bg-soft px-3 py-2">{r.note}</p>}
              {open(r.log_id)}
              <ReasonForm action={closeReportAction} hidden={{ report: r.id }} done="The report is closed."
                buttons={[{ label: "Leave up", value: "up", variant: "secondary" }, { label: "Take down", value: "down", variant: "danger" }]} />
            </li>
          ))}
        </ul>
      )}
      <section aria-labelledby="put-back" className="grid gap-3">
        <h2 id="put-back" className="text-[19px]">Runs taken down</h2>
        {hidden.failed ? <LoadFailed /> : !hidden.rows.length ? <p className="text-[15px] text-muted">No run is taken down.</p> : (
          <ul className="grid gap-3">
            {hidden.rows.map((h) => (
              <li key={h.log_id} className={CARD}>
                <p className="long-text">{h.owner_name ?? "A member"}&apos;s run{h.horse_name ? ` on ${h.horse_name}` : ""} of {longDate(h.run_on)}, taken down {longDate(h.hidden_at.slice(0, DAY_LENGTH))}.</p>
                {open(h.log_id)}
                <ReasonForm action={unhideRunAction} hidden={{ run: h.log_id }} done="The run is back." buttons={[{ label: "Put it back" }]} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
