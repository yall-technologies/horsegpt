import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "../server/admin";
import { reportedBody, reportLog, reportQueue, type ReportStatus } from "../server/admin-moderation";
import { REASON_LABEL } from "@features/trust-safety";
import { Badge, Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { DataTable, FilterLinks, NotOnYet, Section, StatusBadge, td, when } from "./bits";
import { PhotoMatches } from "./photo-matches";
import { BidFlags } from "./bid-flags";
import { ReasonForm } from "./reason-form";
import { ScamSigns } from "./scam-signs";
import { resolveReportAction } from "../services/resolve-report-action";
import { liveNumbers } from "@core/policy/live";
import { REPORTED_KIND } from "../domain/reported-kind";
import { reportDue } from "../domain/report-due";
import { SecondLooks } from "./second-looks";

export const metadata: Metadata = { title: "Reports (admin)" };

const CHECK = "Automatic check"; // how admin_reports names a report nobody sent
const TABS: [ReportStatus, string][] = [["open", "Waiting for a decision"], ["hidden", "Hidden"], ["no_action", "Left up"]];

type AdminReportsProps = { searchParams: Promise<{ status?: string; done?: string; n?: string }> };
async function renderAdminReports(searchParams: AdminReportsProps["searchParams"], basePath: string) {
  await requireAdmin();
  const { status: raw = "open", done, n } = await searchParams;
  const closed = Math.max(1, Number(n) || 1);
  const status: ReportStatus = raw === "hidden" || raw === "no_action" ? raw : "open";
  const [queue, log, { report_answer_hours: hours }] = await Promise.all([reportQueue(status), reportLog(100), liveNumbers(["report_answer_hours"] as const)]);
  const bodies = new Map(await Promise.all(queue.rows.map(async (r) => [r.id, await reportedBody(r)] as const)));
  return (
    <>
      <PageHeader title="Reports" sub="Ads, pages, horses and members that members reported or the scam check found. Decide each one with a reason; every decision is logged." />
      {(done === "hide" || done === "no_action") && (
        <p role="status" className="mb-4 rounded-[12px] border border-ok-line bg-ok-soft px-4 py-3 font-semibold text-ok">
          {done === "hide" ? "Hidden from members." : "Left up. The member who reported it sees it was reviewed."}
          {closed > 1 && ` ${closed} reports on the same item were closed.`} Saved in the log.
        </p>
      )}
      <div className="mb-4"><FilterLinks label="Report status" current={status} items={TABS.map(([k, l]) => ({ key: k, label: l, href: k === "open" ? basePath : `${basePath}?status=${k}` }))} /></div>
      <SecondLooks />
      <Section id="queue" title={TABS.find(([k]) => k === status)![1]}>
        {queue.state === "error" ? <ErrorState title="Reports didn't load" body="Reload the page to try again." />
          : queue.state === "missing" ? <NotOnYet what="The report queue" />
          : queue.rows.length === 0 ? <EmptyState icon="flag" title={status === "open" ? "No open reports" : "Nothing here yet"}
              body={status === "open" ? "When a member reports something, or an ad looks like a scam, it shows up here." : "Decided reports show up here."} />
          : (
            <ul className="grid gap-3">
              {queue.rows.map((r) => {
                const due = reportDue(r.created_at, hours);
                return (
                <li key={r.id}>
                  <Card className="grid gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge>{REPORTED_KIND[r.target_kind] ?? r.target_kind}</Badge>
                      {r.target_href ? <Link href={r.target_href} className="inline-flex min-h-11 items-center text-[17px] font-semibold long-text">{r.target_label}</Link>
                        : <span className="text-[17px] font-semibold long-text">{r.target_label}</span>}
                      {r.target_hidden && <Badge tone="danger">Already hidden</Badge>}
                      {r.same_target_open > 1 && <Badge tone="warn"><span className="tabular-nums">{r.same_target_open}</span> open reports on this</Badge>}
                      {status === "open" && <Badge tone={due.late ? "danger" : "neutral"}>{due.late ? "Late, was due" : "Decide by"} <span className="tabular-nums">{when(due.at)}</span></Badge>}
                      {status !== "open" && <StatusBadge status={r.status} className="ml-auto" />}
                    </div>
                    <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-[15px]">
                      {bodies.get(r.id) && <><dt className="font-semibold">What was reported</dt><dd className="whitespace-pre-wrap long-text">{bodies.get(r.id)!.author}: {bodies.get(r.id)!.body}</dd></>}
                      <dt className="font-semibold">Reason</dt><dd>{REASON_LABEL[r.reason] ?? r.reason}</dd>
                      {r.note && <><dt className="font-semibold">{r.reporter_name === CHECK ? "Why" : "Their note"}</dt><dd className="whitespace-pre-wrap long-text">{r.note}</dd></>}
                      <dt className="font-semibold">Reported by</dt><dd>{r.reporter_name}</dd>
                      <dt className="font-semibold">Owner</dt><dd>{r.owner_name}</dd>
                      <dt className="font-semibold">When</dt><dd className="tabular-nums">{when(r.created_at)}{r.resolved_at && ` · decided ${when(r.resolved_at)}`}</dd>
                    </dl>
                    {r.reason === "minor" && <p className="notice text-[15px]">This report is about a child&rsquo;s details. Decide it today.</p>}
                    {status === "open" && (
                      <ReasonForm action={resolveReportAction} hidden={{ id: r.id, back: basePath }} idPrefix={`r-${r.id}`}
                        reasonLabel="Your reason (saved in the log)" reasonHint="5 to 500 letters. The member who reported it sees only the outcome."
                        buttons={[
                          { value: "no_action", label: "Leave it up" },
                          { value: "hide", label: r.target_kind === "listing" ? "Take the ad down" : r.target_kind === "member" ? "Hide all their pages and horses" : "Hide it from members", variant: "danger", confirm: "Tap again to hide it" },
                        ]} />
                    )}
                  </Card>
                </li>
                );
              })}
            </ul>
          )}
      </Section>
      <PhotoMatches />
      <BidFlags />
      <ScamSigns />
      <Section id="log" title="Decision log" sub="Newest first. Nobody can change this list.">
        {log.state === "error" ? <ErrorState title="The log didn't load" body="Reload the page to try again." />
          : log.rows.length === 0 ? <p className="text-muted">No decisions yet.</p>
          : (
            <DataTable caption="Report decisions, newest first" head={["When", "Admin", "Decision", "Item", "Reason reported", "Admin's reason"]}>
              {log.rows.map((l, i) => (
                <tr key={i}>
                  <td className={`${td} tabular-nums`}>{when(l.acted_at)}</td>
                  <td className={td}>{l.admin_name}</td>
                  <td className={td}>{l.action === "hide" ? "Hid it" : "Left up"}</td>
                  <td className={`${td} long-text`}>{REPORTED_KIND[l.target_kind] ?? l.target_kind}: {l.target_label}</td>
                  <td className={td}>{REASON_LABEL[l.reason] ?? l.reason}</td>
                  <td className={`${td} long-text`}>{l.note ?? "—"}</td>
                </tr>
              ))}
            </DataTable>
          )}
      </Section>
    </>
  );
}

export async function AdminReports({ searchParams }: AdminReportsProps) {
  return renderAdminReports(searchParams, "/admin/reports");
}

export async function StudioAdminReports({ searchParams }: AdminReportsProps) {
  return renderAdminReports(searchParams, "/studio/moderation");
}
