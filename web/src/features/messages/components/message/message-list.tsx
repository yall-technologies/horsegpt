"use client";
import { Fragment } from "react";
import { useHydrated } from "@core/ui/use-hydrated";
import { MutedFold } from "@features/trust-safety";
import type { ChatHead, ChatMessage, ChatRules } from "../../domain/types";
import { layOut } from "../../domain/lay-out";
import { LocalTime } from "../parts/local-time";
import { Bubble } from "./bubble";
import { EditBox } from "./edit-box";

type Props = {
  list: ChatMessage[]; head: ChatHead; newSince: string | null; readAt: string | null; rules: ChatRules; editing: string | null;
  onOpen: (id: string) => void; onReply: (m: ChatMessage) => void; onEdited: () => void; refresh: () => Promise<void>;
};
const LINE = "my-1 flex items-center gap-3 text-[13.5px] font-semibold text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line";

export function MessageList({ list, head, newSince, readAt, rules, editing, onOpen, onReply, onEdited, refresh }: Props) {
  const here = useHydrated();
  const many = head.kind === "group" || head.kind === "barn";
  const fresh = newSince ? list.find((m) => !m.mine && m.created_at > newSince)?.id : undefined;
  const lastMine = list.findLast((m) => m.mine);
  const read = lastMine && readAt && readAt >= lastMine.created_at ? lastMine.id : null;
  return (
    <ol aria-label="Messages" className="grid gap-1">
      {layOut(list).map(({ m, day, first, last }) => (
        <Fragment key={m.id}>
          {day && here ? <li className={LINE}><LocalTime iso={m.created_at} show="day" /></li> : null}
          {m.id === fresh && m.id !== list[0]?.id ? <li className={LINE}>New</li> : null}
          <li id={`m-${m.id}`} className={`flex scroll-mt-24 ${m.mine ? "justify-end" : "justify-start"} ${last ? "mb-2" : ""}`}>
            {editing === m.id ? <EditBox m={m} max={rules.length} onDone={onEdited} />
              : <MutedFold on={many && Boolean(m.muted)} name={m.sender_name}><Bubble m={m} named={many && first && !m.mine} last={last} read={read === m.id} onOpen={() => onOpen(m.id)} onReply={() => onReply(m)} refresh={refresh} /></MutedFold>}
          </li>
        </Fragment>
      ))}
    </ol>
  );
}
