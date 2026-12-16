import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/data/admin";
import { adminTickets, TOPIC_LABEL } from "@/lib/data/support";
import { ButtonLink, EmptyState, ErrorState, PageHeader } from "@/components/ui";
import { DataTable, FilterLinks, NotOnYet, StatusBadge, td, when } from "@/components/admin/bits";

export const metadata: Metadata = { title: "Support (admin)" };
const TABS = [["open", "Needs a reply"], ["waiting", "Waiting on member"], ["closed", "Closed"], ["all", "All"], ["feedback", "Tester feedback"]] as const;

export default async function AdminSupport({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireAdmin();
  const { status: raw = "open" } = await searchParams;
  const status = TABS.some(([k]) => k === raw) ? raw : "open";
  const res = await adminTickets(status);
  return (
    <>
      <PageHeader title="Support" sub="Messages from the contact form. A copy of each also goes to support@horsegpt.com. Reply target: 2 business days."
        action={<ButtonLink href="/admin/support-replies" variant="secondary" size="sm" icon="copy">Ready-made replies</ButtonLink>} />
      <div className="mb-4"><FilterLinks label="Ticket status" current={status} items={TABS.map(([k, l]) => ({ key: k, label: l, href: k === "open" ? "/admin/support" : `/admin/support?status=${k}` }))} /></div>
      {res.state === "error" ? <ErrorState title="Tickets didn't load" body="Reload the page to try again." />
        : res.state === "missing" ? <NotOnYet what="The support inbox" body={<>Until it is, members email <a href="mailto:support@horsegpt.com">support@horsegpt.com</a> and you answer from the mailbox. The ready-made replies work now.</>} />
        : res.rows.length === 0 ? <EmptyState icon="chat" title={status === "open" ? "Nothing needs a reply" : status === "feedback" ? "No tester feedback yet" : "No tickets here"}
            body={status === "feedback" ? "Notes from the Send feedback button in a test build show up here." : "New messages from the contact form show up here."} />
        : (
          <DataTable caption="Support tickets, newest first" head={["Subject", "Member", "Topic", "Status", "Last change"]}>
            {res.rows.map((t) => (
              <tr key={t.id}>
                <td className={`${td} long-text`}><Link href={`/admin/support/${t.id}`} className="inline-flex min-h-11 items-center font-semibold">{t.subject || "No subject"}</Link></td>
                <td className={td}>{t.display_name ?? "—"}{t.member_no != null && <span className="block text-[14px] text-muted tabular-nums">#{t.member_no}</span>}</td>
                <td className={td}>{TOPIC_LABEL[t.topic] ?? t.topic}</td>
                <td className={td}><StatusBadge status={t.status} /></td>
                <td className={`${td} tabular-nums`}>{when(t.updated_at ?? t.created_at)}</td>
              </tr>
            ))}
          </DataTable>
        )}
    </>
  );
}
