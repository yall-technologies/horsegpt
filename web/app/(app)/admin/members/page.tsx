import type { Metadata } from "next";
import Link from "next/link";
import { listMembers, requireAdmin } from "@/lib/data/admin";
import { Button, EmptyState, ErrorState, PageHeader } from "@/components/ui";
import { DataTable, FilterLinks, NotOnYet, StatusBadge, day, td } from "@/components/admin/bits";

export const metadata: Metadata = { title: "Members (admin)" };

const STATUSES = [["all", "Everyone"], ["active", "Active"], ["frozen", "On hold"], ["banned", "Banned"]] as const;

export default async function AdminMembers({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await requireAdmin();
  const { q = "", status = "all" } = await searchParams;
  const res = await listMembers(q, status);
  const qs = (st: string) => `/admin/members?${new URLSearchParams({ ...(q ? { q } : {}), ...(st !== "all" ? { status: st } : {}) })}`;
  return (
    <>
      <PageHeader title="Members" sub="Look up a member by name, email or member number. Open one to see their invites and reports, or put the account on hold." />
      <form role="search" className="mb-4 flex flex-wrap items-end gap-2">
        {status !== "all" && <input type="hidden" name="status" value={status} />}
        <div className="field min-w-0 flex-1 basis-64">
          <label htmlFor="q">Name, email or member number</label>
          <input id="q" name="q" defaultValue={q} className="input min-h-14 md:min-h-12" maxLength={80} placeholder="Sample Rider, or 1024" />
        </div>
        <Button type="submit" variant="primary" icon="search">Search members</Button>
      </form>
      <div className="mb-4"><FilterLinks label="Filter by account status" current={status} items={STATUSES.map(([k, l]) => ({ key: k, label: l, href: qs(k) }))} /></div>
      {res.state === "error" ? <ErrorState title="Members didn't load" body="Reload the page to try again. Nothing was changed." />
        : res.state === "missing" ? <NotOnYet what="Member lookup" />
        : res.rows.length === 0 ? <EmptyState icon="user" title={q ? "No member matches" : "No members here"} body={q ? "Check the spelling, or search by member number." : "Nobody has this account status."} />
        : (
          <>
            <DataTable caption={`Members, newest first (${res.rows.length})`} head={["Member", "Number", ...(res.withEmail ? ["Email"] : []), "Status", "Joined", "Invited by"]}>
              {res.rows.map((m) => (
                <tr key={m.user_id}>
                  <td className={td}><Link href={`/admin/members/${m.member_no}`} className="inline-flex min-h-11 items-center font-semibold long-text">{m.first_name} {m.last_name}</Link></td>
                  <td className={`${td} tabular-nums`}>#{m.member_no}</td>
                  {res.withEmail && <td className={`${td} long-text`}>{m.email ?? "—"}</td>}
                  <td className={td}><StatusBadge status={m.status} /></td>
                  <td className={`${td} tabular-nums`}>{day(m.created_at)}</td>
                  <td className={td}>{m.invited_by_name ?? "—"}</td>
                </tr>
              ))}
            </DataTable>
            <p className="mt-2 text-[14px] text-muted tabular-nums">{res.rows.length} shown{res.rows.length >= 200 ? " (the first 200; search to narrow it down)" : ""}.{!res.withEmail && " Email search opens when the member lookup function is switched on."}</p>
          </>
        )}
    </>
  );
}
