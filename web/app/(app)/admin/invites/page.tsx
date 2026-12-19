import type { Metadata } from "next";
import Link from "next/link";
import { listInvites, memberNames, requireAdmin } from "@/lib/data/admin";
import { InviteMaker } from "@features/invites-affiliates";
import { Button, ButtonLink, Card, EmptyState, ErrorState, PageHeader } from "@/components/ui";
import { DataTable, FilterLinks, NotOnYet, Section, StatusBadge, day, td } from "@/components/admin/bits";
import { ConfirmButton } from "@/components/confirm-button";
import { buttonClass } from "@/components/ui/button";
import { revokeInviteAction } from "../actions";

export const metadata: Metadata = { title: "Invites (admin)" };

const FILTERS = [["all", "All"], ["ok", "Not used yet"], ["used", "Joined"], ["expired", "Expired"], ["revoked", "Turned off"]] as const;

export default async function AdminInvites({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  await requireAdmin();
  const { q = "", status = "all" } = await searchParams;
  const res = await listInvites(q);
  const rows = status === "all" ? res.rows : res.rows.filter((r) => r.status === status);
  const names = await memberNames(rows.map((r) => r.used_by));
  const href = (st: string) => `/admin/invites?${new URLSearchParams({ ...(q ? { q } : {}), ...(st !== "all" ? { status: st } : {}) })}`;
  const csv = `/admin/invites/export${q ? `?q=${encodeURIComponent(q)}` : ""}`;
  return (
    <>
      <PageHeader title="Invites" sub="Every invite link, who made it, and who used it to join." />
      <Section id="make" title="Make an invite">
        <Card><InviteMaker /></Card>
      </Section>
      <Section id="all" title="All invites"
        action={<ButtonLink href={csv} variant="secondary" size="sm" icon="file" prefetch={false}>Download spreadsheet (CSV)</ButtonLink>}>
        <form role="search" className="flex flex-wrap items-end gap-2">
          {status !== "all" && <input type="hidden" name="status" value={status} />}
          <div className="field min-w-0 flex-1 basis-64">
            <label htmlFor="q">Search by email, note, code or inviter</label>
            <input id="q" name="q" defaultValue={q} className="input min-h-14 md:min-h-12" maxLength={80} />
          </div>
          <Button type="submit" variant="secondary" icon="search">Search invites</Button>
        </form>
        <FilterLinks label="Filter invites" current={status} items={FILTERS.map(([k, l]) => ({ key: k, label: l, href: href(k) }))} />
        {res.state === "error" ? <ErrorState title="Invites didn't load" body="Reload the page to try again." />
          : res.state === "missing" ? <NotOnYet what="The invite list" />
          : rows.length === 0 ? <EmptyState icon="invite" title={q || status !== "all" ? "No invites match" : "No invites yet"} body={q || status !== "all" ? "Try another search or filter." : "Make the first invite link above."} />
          : (
            <>
              <DataTable caption={`Invites, newest first (${rows.length})`} head={["Sent to", "Made by", "Status", "Made", "Opened", "Joined as", ""]}>
                {rows.map((r) => {
                  const who = r.used_by ? names.get(r.used_by) : null;
                  return (
                    <tr key={r.id}>
                      <td className={`${td} long-text`}>{r.email ?? "Unknown"}{r.label && <span className="block text-[14px] text-muted">{r.label}</span>}</td>
                      <td className={td}>{r.inviter_id ? r.inviter_name : "Setup"}</td>
                      <td className={td}><StatusBadge status={r.status} /></td>
                      <td className={`${td} tabular-nums`}>{day(r.created_at)}{r.sent_at && <span className="block text-[14px] text-muted">sent by {r.channel}</span>}</td>
                      <td className={`${td} tabular-nums`}>{day(r.opened_at)}</td>
                      <td className={td}>{who ? <Link href={`/admin/members/${who.member_no}`}>{who.name}</Link> : r.used_at ? day(r.used_at) : "—"}</td>
                      <td className={td}>{r.status === "ok" && (
                        <form action={revokeInviteAction}>
                          <input type="hidden" name="id" value={r.id} />
                          <ConfirmButton label="Turn off" confirmLabel="Tap again to turn off" className={buttonClass("danger", "sm")} />
                        </form>
                      )}</td>
                    </tr>
                  );
                })}
              </DataTable>
              <p className="text-[14px] text-muted tabular-nums">{rows.length} shown (up to 5,000). The spreadsheet has every row.</p>
            </>
          )}
      </Section>
    </>
  );
}
