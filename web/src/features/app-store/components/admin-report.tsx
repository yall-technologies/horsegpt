import { Badge } from "@core/ui/badge";
import { adminCloseReport } from "../actions/admin-close-report";
import type { AdminAppReport } from "../domain/admin-types";
import { REPORT_KINDS, REPORT_REASONS } from "../domain/admin-words";
import { AdminForm } from "./admin-form";
import { AdminStep } from "./admin-step";

export function AdminReport({ report }: { report: AdminAppReport }) {
  const review = report.kind === "review";
  return (
    <li className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <h3 className="long-text"><span>{REPORT_KINDS[report.kind]}</span> <span>{report.about}</span></h3>
      {review && report.stars !== null && <p><span className="num">{report.stars}</span> <span>out of 5 stars</span></p>}
      {review && <p className="long-text whitespace-pre-wrap rounded-[12px] border border-line bg-side p-3">{report.words ?? "No words, only stars."}</p>}
      <p className="flex flex-wrap items-center gap-2"><span>Reported for</span> <Badge tone="warn">{REPORT_REASONS[report.reason] ?? "Something else"}</Badge></p>
      {report.note && <p className="long-text"><span className="font-semibold">Note:</span> <span>{report.note}</span></p>}
      {report.needs_other ? <p className="notice">This is about something of yours. Somebody else on staff has to settle it.</p> : (
        <>
          <AdminStep label="Hide it" danger>
            <p className="notice">{review ? "Other members stop seeing this review." : "This removes the app for everyone. The maker is told and reads your reason."}</p>
            <AdminForm action={adminCloseReport} hidden={{ report: report.id, hide: "true" }} submit="Yes, hide it" />
          </AdminStep>
          <AdminStep label="Leave it">
            <p className="text-muted">It stays up and the report is closed.</p>
            <AdminForm action={adminCloseReport} hidden={{ report: report.id, hide: "false" }} submit="Leave it" />
          </AdminStep>
        </>
      )}
    </li>
  );
}
