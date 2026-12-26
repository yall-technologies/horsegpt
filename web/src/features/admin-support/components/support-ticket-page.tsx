import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTicket, TOPIC_LABEL } from "../server/support";
import { Card, ErrorState, PageHeader } from "@core/ui";
import { getT } from "@core/i18n/server";
import { StatusBadge } from "./bits";
import { CloseMyTicketButton } from "./close-my-ticket-button";
import { TicketThread } from "./ticket-thread";
import { MemberReply } from "./member-reply";
import { TicketRatingCard } from "./ticket-rating-card";

export const metadata: Metadata = { title: "Your message" };

export async function MyTicket({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const t = await getTicket(id);
  if (t.state === "error") return <ErrorState title="This message didn't load" body="Reload the page to try again." />;
  if (!t.ticket) notFound();
  const k = t.ticket;
  const say = await getT();
  return (
    <div className="max-w-2xl">
      <p className="mb-2"><Link href="/support" className="inline-flex min-h-11 items-center">Back to help and support</Link></p>
      <PageHeader title={k.subject || TOPIC_LABEL[k.topic] || "Your message"} sub={TOPIC_LABEL[k.topic]}>
        <div className="mt-2"><StatusBadge status={k.status === "waiting" ? "replied" : k.status} /></div>
      </PageHeader>
      <div className="grid gap-5">
        <TicketThread messages={t.messages} viewer="member" />
        {k.status === "open" && <p className="text-[15px] text-muted">We answer within 2 business days.</p>}
        {k.status === "closed" && <p role="status" className="text-[15px] text-muted">{say("ticket.closed")}</p>}
        {k.status === "closed" && <TicketRatingCard id={k.id} />}
        <Card><MemberReply id={k.id} /></Card>
        {k.status !== "closed" && <CloseMyTicketButton id={k.id} />}
      </div>
    </div>
  );
}
