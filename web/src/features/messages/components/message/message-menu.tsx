"use client";
import { useState, useTransition } from "react";
import { Icon } from "@core/ui";
import { ReportSheet } from "@/components/social/report-sheet";
import { ReportButton } from "@/components/groups/report-button";
import { Dialog } from "@/components/riding/dialog";
import { BlockButton } from "@features/trust-safety";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { REACTIONS } from "../../config/reactions";
import { ICON, MINUTE_MS } from "../../config/ui";
import { deleteMessage } from "../../actions/delete-message";
import { mutePerson } from "../../actions/mute-person";
import { markMessage } from "../../actions/mark-message";
import { reactTo } from "../../actions/react-to";
import type { ChatHead, ChatMessage, RoomRules, Result } from "../../domain/types";
import { LaterForm } from "../later/later-form";
import { MenuLine } from "../parts/menu-line";
import { OldWords } from "./old-words";

type Props = {
  m: ChatMessage | null; head: ChatHead; rules: RoomRules; canWrite: boolean; onClose: () => void; onReply: (m: ChatMessage) => void; onEdit: (id: string) => void; onMuted: (sender: string, on: boolean) => void; refresh: () => Promise<void>;
};

/** Everything one message can do. Opens from its button, or by holding the message on a phone. */
export function MessageMenu({ m, onClose, ...rest }: Props) {
  return <Dialog open={Boolean(m)} onClose={onClose} title="Message">{m ? <Choices key={m.id} m={m} onClose={onClose} {...rest} /> : null}</Dialog>;
}

function Choices({ m, head, rules, canWrite, onClose, onReply, onEdit, onMuted, refresh }: Omit<Props, "m"> & { m: ChatMessage }) {
  const [busy, run] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const [more, setMore] = useState<"remind" | "old" | "sure" | null>(null);
  const canEdit = useBrowserValue(() => Date.parse(m.created_at) > Date.now() - rules.editMinutes * MINUTE_MS, false) && m.mine && Boolean(m.body) && !m.card && !m.automatic;
  const act = (job: () => Promise<Result>) => run(async () => { const r = await job(); if (!r.ok) { setProblem(r.error); return; } await refresh(); onClose(); });
  const canPin = canWrite && (head.kind === "direct" || head.kind === "page" || head.can_manage);
  if (more === "remind") return <LaterForm chat={head.chat} kind="remind" message={m.id} body={m.body ?? "Message"} days={rules.laterDays} state={rules.laterState} onDone={onClose} />;
  if (more === "old") return <OldWords chat={head.chat} id={m.id} />;
  return (
    <div className="grid gap-1" aria-busy={busy}>
      {problem ? <p role="alert" className="error-box">{problem}</p> : null}
      {canWrite && !m.hidden ? (
        <div role="group" aria-label="React" className="mb-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {REACTIONS.map((r) => <button key={r.kind} type="button" disabled={busy} onClick={() => act(() => reactTo(m.id, r.kind))} className="grid min-h-16 place-items-center gap-1 rounded-[12px] border border-line px-1 py-2 text-[13.5px] font-semibold hover:bg-soft"><Icon name={r.icon} size={ICON.big} />{r.label}</button>)}
        </div>
      ) : null}
      {canWrite ? <MenuLine icon="chat" onClick={() => { onReply(m); onClose(); }}>Reply</MenuLine> : null}
      {m.body ? <MenuLine icon="copy" onClick={() => act(async () => { await navigator.clipboard.writeText(m.body ?? ""); return { ok: true, data: null }; })}>Copy</MenuLine> : null}
      <MenuLine icon="bookmark" onClick={() => act(() => markMessage(m.id, "saved", !m.saved))}>{m.saved ? "Take off your saved list" : "Save for yourself"}</MenuLine>
      {canPin ? <MenuLine icon="pin" onClick={() => act(() => markMessage(m.id, "pinned", !m.pinned))}>{m.pinned ? "Unpin" : "Pin for everyone here"}</MenuLine> : null}
      {rules.later ? <MenuLine icon="clock" onClick={() => setMore("remind")}>Remind me about this</MenuLine> : null}
      {canEdit ? <MenuLine icon="pencil" onClick={() => onEdit(m.id)}>Change the words</MenuLine> : null}
      {m.edited_at ? <MenuLine icon="eye" onClick={() => setMore("old")}>See what it said before</MenuLine> : null}
      {m.mine || (head.kind === "group" && head.can_manage) ? (more === "sure"
        ? <MenuLine icon="trash" danger onClick={() => act(() => deleteMessage(m.id))}>Tap again to delete it for everyone</MenuLine>
        : <MenuLine icon="trash" danger onClick={() => setMore("sure")}>Delete</MenuLine>) : null}
      {head.kind === "group" && !m.mine ? (
        <MenuLine icon={m.muted ? "eye" : "eyeOff"} onClick={() => act(async () => { const r = await mutePerson(m.sender, !m.muted); if (r.ok) onMuted(m.sender, !m.muted); return r; })}>{m.muted ? `Unmute ${m.sender_name}` : `Mute ${m.sender_name}`}</MenuLine>
      ) : null}
      {m.mine || m.automatic ? null : (
        <div className="mt-2 flex flex-wrap items-start gap-2 border-t border-line pt-3">
          {head.kind === "direct" || head.kind === "page" ? <ReportSheet kind="message" id={m.id} what="this message" compact />
            : <ReportButton kind="group_message" id={m.id} what={`this message from ${m.sender_name}`} compact />}
          <BlockButton userId={m.sender} back="/messages" label={`Block ${m.sender_name}`} />
        </div>
      )}
    </div>
  );
}
