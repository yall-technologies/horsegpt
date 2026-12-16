import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTicket, TOPIC_LABEL } from "@/lib/data/support";
import { Card, ErrorState, PageHeader } from "@/components/ui";
import { StatusBadge } from "@/components/admin/bits";
import { TicketThread } from "@/components/support/ticket-thread";
import { MemberReply } from "@/components/support/member-reply";

export const metadata: Metadata = { title: "Your message" };

export default async function MyTicket({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const t = await getTicket(id);
  if (t.state === "error") return <ErrorState title="This message didn't load" body="Reload the page to try again." />;
  if (!t.ticket) notFound();
  const k = t.ticket;
  return (
    <div className="max-w-2xl">
      <p className="mb-2"><Link href="/support" className="inline-flex min-h-11 items-center">Back to help and support</Link></p>
      <PageHeader title={k.subject || TOPIC_LABEL[k.topic] || "Your message"} sub={TOPIC_LABEL[k.topic]}>
        <div className="mt-2"><StatusBadge status={k.status === "waiting" ? "replied" : k.status} /></div>
      </PageHeader>
      <div className="grid gap-5">
        <TicketThread messages={t.messages} viewer="member" />
        {k.status === "open" && <p className="text-[15px] text-muted">We answer within 2 business days.</p>}
        <Card><MemberReply id={k.id} /></Card>
      </div>
    </div>
  );
}
