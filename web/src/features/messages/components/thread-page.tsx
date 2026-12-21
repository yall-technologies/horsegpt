import { ReportBlock, Button, PageHeader } from "@core/ui";
import { getMe } from "@core/supabase/server";
import { loadThread } from "../services/load-thread";
import { sendDm } from "../actions/send-dm";

export async function ThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await getMe();
  const rows = await loadThread(id);
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <PageHeader title="BarnLine chat" sub="Private message. Report or block stays on this screen." />
      <ReportBlock targetHref={`/messages/${id}`} />
      <ol className="grid gap-2">
        {rows.map((m) => (
          <li key={m.id} className="rounded-[16px] border border-line bg-card px-4 py-3">
            <p>{m.body}</p>
            {m.scrub_warned ? <p className="text-[14px] text-muted">A phone or email was removed from this message.</p> : null}
            <p className="text-[14px] text-muted">{m.sender_id === me?.userId ? "You" : "Them"}</p>
          </li>
        ))}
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
