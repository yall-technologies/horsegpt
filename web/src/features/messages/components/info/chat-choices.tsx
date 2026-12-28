"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui";
import { setChat } from "../../actions/set-chat";
import type { ChatChoice, ChatHead } from "../../domain/types";
import { MUTE_CHOICES } from "../../config/ui";
import { LocalTime } from "../parts/local-time";
import { Nickname } from "./nickname";

const AWAY: readonly ChatChoice[] = ["archived", "cleared", "unread"];

export function ChatChoices({ head, canMute }: { head: ChatHead; canMute: boolean }) {
  const router = useRouter();
  const [busy, run] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const set = (what: ChatChoice, value: string) => run(async () => {
    const r = await setChat(head.chat, what, value);
    setProblem(r.ok ? null : r.error);
    if (!r.ok) return;
    if (AWAY.includes(what) && value !== "off") router.push("/messages"); else router.refresh();
  });
  const many = head.kind === "group" || head.kind === "barn";
  const until = head.muted_until && Number.isFinite(Date.parse(head.muted_until)) ? head.muted_until : null;
  return (
    <section aria-label="This chat" className="grid gap-4" aria-busy={busy}>
      {problem ? <p role="alert" className="error-box">{problem}</p> : null}
      <div className="grid gap-2">
        <h2 className="text-[19px]">Alerts</h2>
        {head.alerts === "muted" ? (
          <div className="flex flex-wrap items-center gap-3"><p>Muted{until ? <> until <LocalTime iso={until} show="due" /></> : null}.</p><Button size="sm" disabled={busy} onClick={() => set("muted", "off")}>Turn alerts back on</Button></div>
        ) : (
          <>
            {many ? (
              <div className="field"><label htmlFor="alerts">Alert me about</label>
                <select id="alerts" defaultValue={head.alerts} disabled={busy} onChange={(e) => set("alerts", e.target.value)} className="input"><option value="all">Every message</option><option value="mentions">Only messages that name me</option><option value="none">Nothing</option></select></div>
            ) : null}
            {canMute ? <div className="flex flex-wrap gap-2">{MUTE_CHOICES.map((m) => <Button key={m.value} size="sm" disabled={busy} onClick={() => set("muted", m.value)}>{m.label}</Button>)}</div> : null}
          </>
        )}
      </div>
      {many ? null : <Nickname chat={head.chat} now={head.nickname} />}
      <div className="grid gap-2">
        <h2 className="text-[19px]">Your list</h2>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon="pin" disabled={busy} onClick={() => set("pinned", head.pinned ? "off" : "on")}>{head.pinned ? "Unpin" : "Pin to the top"}</Button>
          <Button size="sm" disabled={busy} onClick={() => set("unread", "on")}>Mark as new</Button>
          <Button size="sm" disabled={busy} onClick={() => set("archived", head.archived ? "off" : "on")}>{head.archived ? "Take out of the archive" : "Archive this chat"}</Button>
          <Button size="sm" variant="danger" icon="trash" disabled={busy} onClick={() => (sure ? set("cleared", "on") : setSure(true))}>{sure ? "Tap again to clear it for you" : "Clear this chat"}</Button>
        </div>
        <p className="text-[14.5px] text-muted">Clearing empties the chat for you only. The other people keep their copy.</p>
      </div>
    </section>
  );
}
