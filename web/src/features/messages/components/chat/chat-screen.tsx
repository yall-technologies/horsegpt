import { readLiveFlag } from "@core/policy/live-flag";
import { memberHandle } from "@/lib/data/handles";
import { ReportButton } from "@/components/groups/report-button";
import { ScamWarning } from "@features/trust-safety";
import { chatWarnings } from "@features/trust-safety/server";
import type { ChatHead } from "../../domain/types";
import { listChats } from "../../services/list-chats";
import { chatMessages } from "../../services/chat-messages";
import { chatPulse } from "../../services/chat-pulse";
import { chatPeople } from "../../services/people";
import { pageReplies } from "../../services/page-replies";
import { laterState } from "../../services/later-state";
import { chatRules } from "../../services/rules";
import { rows } from "../../services/rows";
import { ChatList } from "../inbox/chat-list";
import { MessagePageButton } from "../pages/message-page-button";
import { ChatSafety } from "../chat-safety";
import { ChatHeader } from "./chat-header";
import { ChatRoom } from "./chat-room";

const AFTER_MS = 1;
/** One open chat of any kind, with the other chats beside it on a laptop. home is where "back" goes. */
export async function ChatScreen({ head, me, at, home = "/messages" }: { head: ChatHead; me: string; at?: string; home?: string }) {
  const many = head.kind === "group" || head.kind === "barn";
  const jump = at && !Number.isNaN(Date.parse(at)) ? new Date(Date.parse(at) + AFTER_MS).toISOString() : null;
  const [admin, later] = await Promise.all([chatRules(), laterState()]);
  const rules = { ...admin, laterState: later };
  const [pulse, messages, side, people, replies, handle, cash, warn] = await Promise.all([
    chatPulse(head.chat), chatMessages(head.chat, { before: jump, limit: rules.shown, cover: head.covers_contacts }), listChats(),
    many ? chatPeople(head.chat) : [], head.my_page && head.page_id ? pageReplies(head.page_id) : [], head.kind === "direct" ? memberHandle(head.other_id) : null,
    readLiveFlag("app_yalls_cash_wallet"), chatWarnings(head.chat),
  ]);
  if (!head.blocked && !jump) await rows("msg_read", { p_chat: head.chat });
  return (
    <div className="grid gap-6 md:grid-cols-[300px_minmax(0,1fr)] md:items-start">
      <aside aria-label="Your chats" className="sticky top-2 hidden max-h-[calc(100dvh-7rem)] overflow-y-auto md:block"><ChatList rows={side.rows} current={head.chat} slim /></aside>
      <div className="grid min-w-0">
        <ChatHeader head={head} handle={handle} home={home} cash={cash} />
        {head.other_id ? <ChatSafety chatId={head.chat} otherId={head.other_id} blocked={head.blocked} /> : null}
        {head.kind === "group" ? <div className="justify-self-end pt-1"><ReportButton kind="group" id={head.chat} what="this group" compact /></div> : null}
        <ScamWarning title="Check who this is" why={warn.person} />
        <ChatRoom key={`${head.chat}${jump ?? ""}`} head={head} me={me} rules={rules} people={people} replies={replies} list={messages.list} failed={messages.state === "error"} pulse={pulse} jumped={Boolean(jump)}
          startAgain={head.page_id && head.title === head.page_name ? <MessagePageButton page={head.page_id} /> : null} />
      </div>
    </div>
  );
}
