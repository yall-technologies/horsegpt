import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "../server/admin";
import { getTicket, readyReplies, ticketScreenshot, TOPIC_LABEL } from "../server/support";
import { Button, Card, ErrorState, PageHeader } from "@core/ui";
import { NotOnYet, StatusBadge, when } from "./bits";
import { DeskNoteForm } from "./desk-note-form";
import { DeskPanel } from "./desk-panel";
import { TicketReply } from "./ticket-reply";
import { TicketThread } from "./ticket-thread";
import { ticketReplyAction } from "../services/ticket-reply-action";
import { ticketStatusAction } from "../services/ticket-status-action";
import { isId } from "../domain/desk-view";

export const metadata: Metadata = { title: "Support ticket (admin)" };

export async function AdminTicket({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!isId(id)) notFound();
  const [t, replies, shot] = await Promise.all([getTicket(id), readyReplies(), ticketScreenshot(id).catch(() => null)]);
  if (t.state === "missing") return <NotOnYet what="The support inbox" />;
  if (t.state === "error") return <ErrorState title="This ticket didn't load" body="Reload the page to try again." />;
  if (!t.ticket) notFound();
  const k = t.ticket;
  return (
    <>
      <p className="mb-2"><Link href="/admin/support" className="inline-flex min-h-11 items-center">Back to support</Link></p>
      <PageHeader title={k.subject || "No subject"} sub={<>{TOPIC_LABEL[k.topic] ?? k.topic} · opened <span className="tabular-nums">{when(k.created_at)}</span></>}>
        <div className="mt-2"><StatusBadge status={k.status} /></div>
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="grid min-w-0 content-start gap-5">
          {k.page && <p className="text-[15px]">Sent from: <span className="long-text">{k.page}</span></p>}
          {shot && <p className="text-[15px]">Screenshot: <a href={shot} target="_blank" rel="noreferrer">Open the screenshot</a> (link works for 10 minutes)</p>}
          <TicketThread messages={t.messages} viewer="admin" />
          <Card><TicketReply id={k.id} action={ticketReplyAction} replies={replies.rows} /></Card>
          <Card tone="cream"><DeskNoteForm id={k.id} /></Card>
        </div>
        <div className="grid content-start gap-5">
          <DeskPanel id={k.id} subject={k.subject} />
          <Card tone="cream" className="grid content-start gap-3">
            <h2 className="text-[17px]">Ticket status</h2>
            <form action={ticketStatusAction} className="grid gap-2">
              <input type="hidden" name="id" value={k.id} />
              {k.status !== "closed" && <Button type="submit" name="status" value="closed">Close ticket</Button>}
              {k.status !== "open" && <Button type="submit" name="status" value="open">Reopen</Button>}
            </form>
            <p className="text-[14px] text-muted">A member reply reopens a closed ticket.</p>
          </Card>
        </div>
      </div>
    </>
  );
}
