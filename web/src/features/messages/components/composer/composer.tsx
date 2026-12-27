"use client";
import { useRef, useState } from "react";
import { Button, Icon } from "@core/ui";
import { useOnHydrated } from "@core/ui/use-on-hydrated";
import { ICON } from "../../config/ui";
import { readDraft, saveDraft } from "../../domain/outbox";
import { namedIn } from "../../domain/text-parts";
import type { ChatCard, ChatHead, ChatMessage, ChatPerson, ChatRules, PageReply, SendExtra } from "../../domain/types";
import { useChatFiles } from "../../hooks/use-chat-files";
import { useTypingNote } from "../../hooks/use-typing-note";
import { useVoiceNote } from "../../hooks/use-voice-note";
import { AttachSheet } from "./attach-sheet";
import { FileTray } from "./file-tray";
import { NameHelp } from "./name-help";
import { ReplyingTo } from "./replying-to";
import { VoiceBar } from "./voice-bar";

type Props = {
  head: ChatHead; me: string; rules: ChatRules; people: ChatPerson[]; replies: PageReply[]; replyTo: ChatMessage | null; onNoReply: () => void;
  onSend: (body: string, extra: Omit<SendExtra, "client">) => void;
};
const EVERYONE = "@everyone";
const PLACEHOLDER = { group: "Write a message to the group", barn: "Write a message to the barn team", direct: "Write a message", page: "Write a message" } as const;

export function Composer({ head, me, rules, people, replies, replyTo, onNoReply, onSend }: Props) {
  const box = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [sheet, setSheet] = useState(false);
  const files = useChatFiles(head.chat, me, rules);
  const typing = useTypingNote(head.chat);
  const [lost, setLost] = useState(false);
  const voice = useVoiceNote(rules.voiceSeconds, async ({ file, seconds }) => {
    const sent = await files.uploadNow(file, seconds);
    setLost(!sent);
    if (sent) onSend("", { attachments: [sent] });
  });
  const change = (v: string) => { setText(v); saveDraft(localStorage, me, head.chat, v); if (v.trim()) typing(); };
  useOnHydrated(() => setText(readDraft(localStorage, me, head.chat)));

  const others = people.filter((p) => !p.is_me);
  const label = PLACEHOLDER[head.kind];
  const canSend = files.ready && Boolean(text.trim() || files.attachments.length);
  const send = () => {
    if (!canSend) return;
    onSend(text.trim(), { attachments: files.attachments, mentions: namedIn(text, others), mentions_all: head.can_manage && text.toLowerCase().includes(EVERYONE) });
    change("");
    files.clear();
    box.current?.focus();
  };
  const share = (card: Partial<ChatCard>) => { onSend("", { card }); setSheet(false); };

  if (voice.seconds !== null) return <VoiceBar seconds={voice.seconds} max={rules.voiceSeconds} onStop={voice.stop} />;
  return (
    <form onSubmit={(e) => { e.preventDefault(); send(); }} className="grid gap-2">
      {replyTo ? <ReplyingTo m={replyTo} onClose={onNoReply} /> : null}
      <FileTray files={files} />
      {files.problem || voice.trouble || lost ? <p role="alert" className="error-box">{files.problem ?? voice.trouble ?? "The voice message didn't upload. Check your signal and record it again."}</p> : null}
      <NameHelp box={box} text={text} people={others} everyone={head.can_manage} onPick={change} />
      <div className="flex items-end gap-1.5">
        <Button variant="ghost" size="icon" icon="plus" aria-label="Add a photo, file, horse or poll" onClick={() => setSheet(true)} className="shrink-0" />
        <textarea ref={box} value={text} onChange={(e) => change(e.target.value)} aria-label={label} placeholder="Message" maxLength={rules.length} rows={1}
          onPaste={(e) => { const got = [...e.clipboardData.files]; if (got.length) { e.preventDefault(); files.add(got); } }}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(); } }}
          className="input max-h-40 min-h-12 min-w-0 flex-1 resize-none py-3 text-[16.5px] [field-sizing:content]" />
        {rules.voice && !text.trim() && !files.picked.length
          ? <Button icon="mic" aria-label="Record a voice message" onClick={() => void voice.start()} className="shrink-0 px-4">Voice</Button>
          : <Button type="submit" variant="primary" disabled={!canSend} className="shrink-0 px-4"><Icon name="send" size={ICON.normal} />Send</Button>}
      </div>
      <AttachSheet open={sheet} onClose={() => setSheet(false)} rules={rules} chat={head.chat} replies={replies} text={text} onFiles={(f) => { files.add(f); setSheet(false); }} onCard={share}
        onWords={(w) => { change(w); setSheet(false); box.current?.focus(); }} />
    </form>
  );
}
