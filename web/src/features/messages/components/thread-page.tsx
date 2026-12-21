import { ReportBlock, PageHeader } from "@core/ui";
import { getThread, listMessages, markRead } from "@/lib/data/messages";
import { isUuid } from "@/lib/social-core";
import { MessageComposer } from "@/components/social/composers";
import { deleteMessageAction } from "@/lib/data/social-actions";
import { loadThread } from "../services/load-thread";
import { sendDm } from "../actions/send-dm";
import { scrubDm } from "../domain/scrub-dm";
import { Button } from "@core/ui";

export async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return <PageHeader title="Conversation" sub="That chat link is not valid." />;
  const [info, msgs] = await Promise.all([getThread(id), listMessages(id)]);
  const barn = await loadThread(id);
  const t = info.rows[0];
  if (t && !t.blocked) await markRead(id);
  const rows = msgs.rows.length > 0 ? msgs.rows.map((m) => ({ id: m.id, body: scrubDm(m.body).text, mine: m.from_me })) : barn.map((m) => ({ id: m.id, body: m.body, mine: false }));
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <PageHeader title={t?.other_name ?? "BarnLine chat"} sub="Private message. Report or block stays on this screen." />
      <ReportBlock targetHref={`/messages/${id}`} />
      <ol className="grid gap-2">
        {rows.map((m) => (
          <li key={m.id} className="rounded-[16px] border border-line bg-card px-4 py-3">
            <p>{m.body}</p>
            <form action={deleteMessageAction}>
              <input type="hidden" name="message" value={m.id} />
              <input type="hidden" name="thread" value={id} />
              <button type="submit" className="text-[14px] font-semibold">Delete</button>
            </form>
          </li>
        ))}
      </ol>
      {msgs.rows.length > 0 ? <MessageComposer threadId={id} /> : (
        <form action={sendDm} className="grid gap-2">
          <input type="hidden" name="thread_id" value={id} />
          <label htmlFor="body">Message</label>
          <textarea id="body" name="body" required className="input min-h-12" />
          <Button type="submit" variant="primary">Send</Button>
        </form>
      )}
    </div>
  );
}
