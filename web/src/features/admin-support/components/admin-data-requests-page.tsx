import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "../server/admin";
import { adminDataRequests } from "../server/support";
import { Badge, Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { FilterLinks, NotOnYet, StatusBadge, day } from "./bits";
import { ReasonForm } from "./reason-form";
import { dataRequestAction } from "../services/data-request-action";

const BARE_5 = 5;
const BARE_86_400_000 = 86_400_000;
export const metadata: Metadata = { title: "Data requests (admin)" };
const TABS = [["open", "Open"], ["in_progress", "In progress"], ["done", "Done"], ["all", "All"]] as const;
const KIND: Record<string, string> = { export: "Copy of their data", delete: "Delete account and data", correct: "Correct something", hide: "Hide their name" };

// Whole days from now until a due date (negative when late).
function daysUntil(s: string | null) {
  return s ? Math.ceil((new Date(s).getTime() - Date.now()) / BARE_86_400_000) : null;
}

export async function AdminDataRequests({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin();
  const { status: raw = "open" } = await searchParams;
  const status = TABS.some(([k]) => k === raw) ? raw : "open";
  const res = await adminDataRequests(status);
  return (
    <>
      <PageHeader title="Data requests" sub="Members asking for a copy of their data, a correction, their name hidden, or their account deleted. Each must be finished within 30 days." />
      <div className="mb-4"><FilterLinks label="Request status" current={status} items={TABS.map(([k, l]) => ({ key: k, label: l, href: k === "open" ? "/admin/data-requests" : `/admin/data-requests?status=${k}` }))} /></div>
      {res.state === "error" ? <ErrorState title="Requests didn't load" body="Reload the page to try again." />
        : res.state === "missing" ? <NotOnYet what="The data request queue" body="Until it is, requests arrive by email at support@horsegpt.com. Answer each within 30 days." />
        : res.rows.length === 0 ? <EmptyState icon="lock" title="No requests here" body="Requests from the Your data page show up here, oldest due first." />
        : (
          <ul className="grid gap-3">
            {[...res.rows].sort((a, b) => String(a.due_at).localeCompare(String(b.due_at))).map((r) => {
              const daysLeft = daysUntil(r.due_at);
              const open = r.status === "open" || r.status === "in_progress";
              return (
                <li key={r.id}>
                  <Card className="grid gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[17px] font-semibold">{KIND[r.kind] ?? r.kind}</span>
                      <StatusBadge status={r.status} />
                      {open && daysLeft != null && <Badge tone={daysLeft <= BARE_5 ? "danger" : "neutral"}><span className="tabular-nums">{daysLeft < 0 ? `${-daysLeft} days late` : `Due in ${daysLeft} days`}</span></Badge>}
                    </div>
                    <p className="text-[15px]">
                      From {r.member_no != null ? <Link href={`/admin/members/${r.member_no}`}>{r.display_name ?? `#${r.member_no}`}</Link> : "someone without an account"}
                      {" "}· asked <span className="tabular-nums">{day(r.created_at)}</span>{r.due_at && <> · due <span className="tabular-nums">{day(r.due_at)}</span></>}
                    </p>
                    {r.kind === "delete" && <p className="text-[15px]">Hide their name on results pages too: <strong>{r.hide_name_on_results == null ? "They didn't say" : r.hide_name_on_results ? "Yes" : "No"}</strong></p>}
                    {r.note && <p className="whitespace-pre-wrap text-[15px] long-text"><span className="font-semibold">Their note: </span>{r.note}</p>}
                    {open && (
                      <ReasonForm action={dataRequestAction} hidden={{ id: r.id }} idPrefix={`d-${r.id}`}
                        reasonLabel="What you did (saved in the audit log)"
                        buttons={[
                          ...(r.status === "open" ? [{ value: "in_progress", label: "Mark in progress" }] : []),
                          { value: "done", label: "Mark done", variant: "primary" as const, confirm: "Tap again to mark done" },
                          { value: "declined", label: "Decline", variant: "danger" as const, confirm: "Tap again to decline" },
                        ]} />
                    )}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
    </>
  );
}
