import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "../server/admin";
import { Card, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { FilterLinks, NotOnYet, day } from "./bits";
import { ReasonForm } from "./reason-form";
import { listWaitlist } from "../services/list-waitlist";
import { waitlistAction } from "../services/waitlist-action";

export const waitlistMetadata: Metadata = { title: "Waitlist (admin)" };
const TABS = [["waiting", "Waiting"], ["invited", "Invited"], ["joined", "Joined"], ["closed", "Closed"]] as const;

/** Everyone who asked for a seat on the public page, longest wait first. */
export async function AdminWaitlist({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin();
  const { status: raw } = await searchParams;
  const status = TABS.find(([k]) => k === raw)?.[0] ?? "waiting";
  const list = await listWaitlist(status);
  const total = list.rows[0]?.total ?? 0;
  return (
    <>
      <PageHeader title="Waitlist" sub="People who asked for a seat. Make an invite for them, then mark them invited here." />
      <p className="mb-4"><Link href="/invite" className="btn btn-primary">Make an invite</Link></p>
      <div className="mb-4"><FilterLinks label="Waitlist status" current={status} items={TABS.map(([k, l]) => ({ key: k, label: l, href: k === "waiting" ? "/admin/waitlist" : `/admin/waitlist?status=${k}` }))} /></div>
      {list.state === "error" ? <ErrorState title="The waitlist didn't load" body="Reload the page to try again." />
        : list.state === "missing" ? <NotOnYet what="The waitlist screen" body="Nobody is lost: names are saved from the public page already." />
        : list.rows.length === 0 ? <EmptyState icon="user" title="Nobody here" body="People who join from the public waitlist page show up here." />
        : (
          <>
            <p role="status" className="mb-3 text-muted">{total > list.rows.length ? `The first ${list.rows.length} of ${total}` : `${total} ${total === 1 ? "person" : "people"}`}</p>
            <ul className="grid gap-3">
              {list.rows.map((r) => (
                <li key={r.id}>
                  <Card className="grid gap-3">
                    <p><strong className="long-text">{r.contact}</strong><span className="text-muted"> · asked {day(r.created_at)}</span></p>
                    {status === "waiting" || status === "invited" ? (
                      <ReasonForm action={waitlistAction} hidden={{ id: r.id }} idPrefix={`w-${r.id}`} reasonLabel="What you did (saved in the audit log)"
                        buttons={status === "waiting" ? [{ value: "invited", label: "Mark invited", variant: "primary" }, { value: "closed", label: "Close" }] : [{ value: "waiting", label: "Back to waiting" }]} />
                    ) : null}
                  </Card>
                </li>
              ))}
            </ul>
          </>
        )}
    </>
  );
}
