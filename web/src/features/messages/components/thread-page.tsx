import { PageHeader, Button, ButtonLink, EmptyState } from "@core/ui";
import { getThread, listMessages, markRead } from "@/lib/data/messages";
import { isUuid, YOUTH_RULE_TEXT } from "@/lib/social-core";
import { MessageComposer } from "@/components/social/composers";
import { deleteMessageAction } from "@/lib/data/social-actions";
import { ReportSheet } from "@/components/social/report-sheet";
import { ScamWarning, chatWarnings } from "@features/trust-safety/server";
import { getMe } from "@core/supabase/server";
import { readLiveFlag } from "@core/policy/live-flag";
import { ChatSafety } from "./chat-safety";
import { chatOther } from "../services/chat-other";
import { loadThread } from "../services/load-thread";
import { sendDm } from "../actions/send-dm";
import { scrubDm } from "../domain/scrub-dm";

const NOT_SENT: Record<string, string> = {
  youth: `Not sent. ${YOUTH_RULE_TEXT}`,
  "not-sent": "Not sent. You may not be able to message this member any more. Check your signal and try again.",
};

export async function ThreadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ note?: string }> }) {
  const [{ id }, { note }] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) return <PageHeader title="Conversation" sub="That chat link is not valid." />;
  const me = await getMe();
  const [barn, warn] = await Promise.all([loadThread(id), chatWarnings(id)]);
  const who = <ScamWarning title="Check who this is" why={warn.person} />;
  if (barn.length > 0) {
    return (
      <div className="mx-auto grid max-w-[760px] gap-3">
        <PageHeader title="BarnLine chat" sub="Private message. Mute, report or block right here." />
        <ChatSafety chatId={id} otherId={barn.find((m) => m.sender_id !== me?.userId)?.sender_id ?? (await chatOther(id))} />
        {who}
        <ol className="grid gap-2">
          {barn.map((m) => {
            const isMine = m.sender_id === me?.userId;
            return (
              <li key={m.id} className="rounded-[16px] border border-line bg-card px-4 py-3">
                <p>{m.body}</p>
                <ScamWarning why={warn.byMessage.get(m.id)} />
                <p className="text-[14px] text-muted">{isMine ? "You" : "Member"}</p>
              </li>
            );
          })}
        </ol>
        {note && Object.hasOwn(NOT_SENT, note) && <p role="alert">{NOT_SENT[note]}</p>}
        <form action={sendDm} className="grid gap-2">
          <input type="hidden" name="thread_id" value={id} />
          <label htmlFor="body">Message</label>
          <textarea id="body" name="body" required className="input min-h-12" />
          <Button type="submit" variant="primary">Send</Button>
        </form>
      </div>
    );
  }
  const [info, msgs, cash] = await Promise.all([getThread(id), listMessages(id), readLiveFlag("app_yalls_cash_wallet")]);
  const t = info.rows[0];
  if (!t) return <EmptyState title="This conversation isn't here" body="It may have been removed, or you aren't in it." action={{ label: "All messages", href: "/messages" }} />;
  if (!t.blocked) await markRead(id);
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <PageHeader title={t?.other_name ?? "Conversation"} sub="Private message. Mute, report or block right here."
        action={cash && t.other_handle && !t.blocked ? <ButtonLink href={`/wallet/request?${new URLSearchParams({ to: t.other_handle })}`} size="sm" icon="wallet">Ask for money</ButtonLink> : undefined} />
      <ChatSafety chatId={id} otherId={t.other_id} blocked={t.blocked} />
      {who}
      <ol className="grid gap-2">
        {msgs.rows.map((m) => (
          <li key={m.id} className="rounded-[16px] border border-line bg-card px-4 py-3">
            <p>{scrubDm(m.body).text}</p>
            <ScamWarning why={warn.byMessage.get(m.id)} />
            {!m.from_me && <ReportSheet kind="message" id={m.id} what="this message" compact />}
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
