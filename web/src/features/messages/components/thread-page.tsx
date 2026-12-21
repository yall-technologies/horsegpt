import { ReportBlock, PageHeader, Button, EmptyState } from "@core/ui";
import { getThread, listMessages, markRead } from "@/lib/data/messages";
import { isUuid } from "@/lib/social-core";
import { MessageComposer } from "@/components/social/composers";
import { deleteMessageAction } from "@/lib/data/social-actions";
import { getMe } from "@core/supabase/server";
import { loadThread } from "../services/load-thread";
import { sendDm } from "../actions/send-dm";
import { scrubDm } from "../domain/scrub-dm";

export async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return <PageHeader title="Conversation" sub="That chat link is not valid." />;
  const me = await getMe();
  const barn = await loadThread(id);
  if (barn.length > 0) {
    return (
      <div className="mx-auto grid max-w-[760px] gap-3">
        <PageHeader title="BarnLine chat" sub="Private message. Report or block stays on this screen." />
        <ReportBlock targetHref={`/messages/${id}`} />
        <ol className="grid gap-2">
          {barn.map((m) => {
            const isMine = m.sender_id === me?.userId;
            return (
              <li key={m.id} className="rounded-[16px] border border-line bg-card px-4 py-3">
                <p>{m.body}</p>
                <p className="text-[14px] text-muted">{isMine ? "You" : "Member"}</p>
              </li>
            );
          })}
        </ol>
        <form action={sendDm} className="grid gap-2">
          <input type="hidden" name="thread_id" value={id} />
          <label htmlFor="body">Message</label>
          <textarea id="body" name="body" required className="input min-h-12" />
          <Button type="submit" variant="primary">Send</Button>
        </form>
      </div>
    );
  }
  const [info, msgs] = await Promise.all([getThread(id), listMessages(id)]);
  const t = info.rows[0];
  if (!t) return <EmptyState title="This conversation isn't here" body="It may have been removed, or you aren't in it." action={{ label: "All messages", href: "/messages" }} />;
  if (!t.blocked) await markRead(id);
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <PageHeader title={t?.other_name ?? "Conversation"} sub="Private message. Report or block stays on this screen." />
      <ReportBlock targetHref={`/messages/${id}`} />
      <ol className="grid gap-2">
        {msgs.rows.map((m) => (
          <li key={m.id} className="rounded-[16px] border border-line bg-card px-4 py-3">
            <p>{scrubDm(m.body).text}</p>
            <form action={deleteMessageAction}>
              <input type="hidden" name="message" value={m.id} />
              <input type="hidden" name="thread" value={id} />
              <button type="submit" className="text-[14px] font-semibold">Delete</button>
            </form>
          </li>
        ))}
      </ol>
      <MessageComposer threadId={id} />
    </div>
  );
}
