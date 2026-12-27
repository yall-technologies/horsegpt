"use client";
import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { Button, buttonClass } from "@core/ui";
import type { ChatHead, ChatMessage, ChatPerson, ChatRules, PageReply, Pulse, SendExtra } from "../../domain/types";
import { whyClosed } from "../../domain/error-text";
import { useChat } from "../../hooks/use-chat";
import { useOutbox } from "../../hooks/use-outbox";
import { useScroll } from "../../hooks/use-scroll";
import { waiting } from "../../hooks/waiting-store";
import { Composer } from "../composer/composer";
import { MessageList } from "../message/message-list";
import { MessageMenu } from "../message/message-menu";
import { WaitingList } from "../message/waiting-list";
import { ChatNotes } from "./chat-notes";
import { ClosedNote } from "./closed-note";
import { RequestBar } from "./request-bar";

type Props = {
  head: ChatHead; me: string; rules: ChatRules; people: ChatPerson[]; replies: PageReply[]; list: ChatMessage[]; failed: boolean; pulse: Pulse; jumped: boolean; startAgain: ReactNode;
};

export function ChatRoom({ head, me, rules, people, replies, list: first, failed, pulse: firstPulse, jumped, startAgain }: Props) {
  const chat = useChat({ chat: head.chat, list: first, pulse: firstPulse, canSend: head.can_send, shown: rules.shown, refreshSeconds: rules.refreshSeconds, still: jumped });
  const outbox = useOutbox(me, head.chat, chat.refresh);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const { list, pulse } = chat;
  const last = list.at(-1);
  const { below, toEnd } = useScroll(list[0]?.id, last?.id ?? outbox.at(-1)?.extra.client, Boolean(last?.mine), jumped);
  const pins = useMemo(() => list.filter((m) => m.pinned), [list]);
  const closed = whyClosed(chat.canSend);
  const open = list.find((m) => m.id === picked) ?? null;

  const send = (body: string, extra: Omit<SendExtra, "client">) => {
    waiting.add({ from: me, chat: head.chat, body, extra: { ...extra, client: crypto.randomUUID(), reply_to: replyTo?.id }, at: new Date().toISOString() });
    setReplyTo(null);
    requestAnimationFrame(toEnd);
  };

  return (
    <div className="-mb-10 grid min-h-[55dvh] grid-rows-[1fr_auto] md:min-h-[calc(100dvh-11.5rem)] md:border-x md:border-line md:bg-card md:px-4">
      <div className="grid content-end gap-3 py-3">
        <ChatNotes head={head} pins={pins} careDays={rules.careDays} failed={failed} />
        {chat.more ? <Button size="sm" variant="ghost" className="justify-self-center" disabled={chat.loading} onClick={() => void chat.older()}>{chat.loading ? "Loading…" : "Show older messages"}</Button> : null}
        {chat.trouble === "older" ? <p role="alert" className="error-box">Older messages didn&rsquo;t load. Tap to try again.</p> : null}
        {list.length === 0 && outbox.length === 0 && !failed ? <p className="py-8 text-center text-muted">{head.kind === "group" ? "No messages yet. Say hello to the group." : `Say hello to ${head.title}.`}</p> : null}
        <MessageList list={list} head={head} newSince={head.last_read_at} readAt={pulse.other_read_at ?? head.other_read_at} onOpen={setPicked} onReply={setReplyTo}
          editing={editing} onEdited={() => { setEditing(null); void chat.refresh(); }} rules={rules} refresh={chat.refresh} />
        <WaitingList list={outbox} />
        <p aria-live="polite" className="min-h-5 text-[14px] text-muted">{pulse.typing.length ? `${pulse.typing.join(", ")} ${pulse.typing.length === 1 ? "is" : "are"} typing…` : chat.trouble === "offline" ? "No signal. New messages show when it comes back." : ""}</p>
      </div>
      <div className="sticky bottom-0 z-10 -mx-4 border-t border-line bg-main px-4 pb-3 pt-2 md:bg-card md:pr-[156px] min-[1800px]:pr-4">
        {below ? <Button size="sm" icon="chevronDown" className="absolute -top-14 left-1/2 -translate-x-1/2 shadow-[var(--shadow-pop)]" onClick={toEnd}>New messages</Button> : null}
        {jumped ? <Link href={`/messages/${head.chat}`} className={buttonClass("primary", "md", "w-full")}>Go to the newest messages</Link>
          : head.state === "request" ? <RequestBar chat={head.chat} name={head.title} other={head.other_id} />
          : closed ? <ClosedNote code={chat.canSend} next={startAgain} />
          : <Composer head={head} me={me} rules={rules} people={people} replies={replies} replyTo={replyTo} onNoReply={() => setReplyTo(null)} onSend={send} />}
      </div>
      <MessageMenu m={open} head={head} rules={rules} canWrite={!closed} onClose={() => setPicked(null)} onReply={setReplyTo}
        onEdit={(id) => { setPicked(null); setEditing(id); }} onMuted={chat.mark} refresh={chat.refresh} />
    </div>
  );
}
