import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { isUuid } from "../domain/is-uuid";
import { callState } from "../services/call-state";
import { callConfig } from "../services/call-config";
import { callSwitches } from "../services/call-switches";
import { callRecapStatus } from "../services/call-recap-status";
import { switchOn } from "../services/switch-on";
import { RecapControl } from "./recap-control";
import { callToolAction } from "../actions/call-tool-action";
import { CallScreen } from "./call-screen";
import { TimeTracker } from "./time-tracker";
import { safetyReads } from "../services/safety-reads";

export const callMetadata: Metadata = { title: "Call" };

// /messages/call/[id]: answer or decline a ringing call, the live call itself, or "Call ended" with a voice-note
// offer. Only members of the call's conversation see it (and a 1:1 call follows the private-message rule).
export async function CallPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = isUuid(id) ? await callState(id) : null;
  if (!s) return <EmptyState icon="speaker" title="This call isn't here" body="It may have ended, or you're not in this conversation." action={{ label: "Back to messages", href: "/messages" }} />;
  const back = <Link href={`/messages/${s.threadId}`} className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Back to the conversation</Link>;
  const title = s.kind === "room" ? "Audio room" : s.kind === "video" ? "Video call" : "Voice call";
  const others = s.people.filter((p) => !p.me).map((p) => p.name).join(", ");
  if (s.ended) {
    return (
      <div className="mx-auto grid max-w-[760px] gap-3">{back}
        <EmptyState icon="speaker" title={s.endReason === "missed" ? "Missed call" : "Call ended"} body="You can leave a voice note in the conversation."
          action={{ label: "Leave a voice note", href: `/messages/${s.threadId}` }} />
        {s.answered && <Link href={`/messages/call/${s.id}/recap`} className="inline-flex min-h-12 items-center justify-self-center font-semibold">Call recap</Link>}
      </div>
    );
  }
  const meHere = s.people.some((p) => p.me && p.here);
  if (!meHere) {
    const hidden = (tool: string) => <><input type="hidden" name="call" value={s.id} /><input type="hidden" name="thread" value={s.threadId} /><input type="hidden" name="tool" value={tool} /></>;
    return (
      <div className="mx-auto grid max-w-[560px] gap-4 text-center">{back}
        <h1 className="text-[26px]">{s.kind === "room" ? "Audio room" : `Incoming ${title.toLowerCase()}`}</h1>
        <p className="text-[18px]">{others || "Someone"}</p>
        <div className="flex justify-center gap-3">
          <form action={callToolAction}>{hidden("join")}<button type="submit" className="btn btn-primary min-h-14 px-6 text-[18px]">{s.kind === "room" ? "Join" : "Answer"}</button></form>
          {s.kind !== "room" && <form action={callToolAction}>{hidden("decline")}<button type="submit" className="btn btn-danger min-h-14 px-6 text-[18px]">Decline</button></form>}
        </div>
      </div>
    );
  }
  const [ice, on, recap, recapOn] = await Promise.all([callConfig(), callSwitches(), callRecapStatus(s.id), switchOn("messages_call_recap_on")]);
  return (
    <div className="mx-auto grid max-w-[1000px] gap-3">{back}
      <h1 className="text-[22px]">{title}{others && <span className="text-muted"> · {others}</span>}</h1>
      {(await safetyReads({ time: true })).timeWanted && <TimeTracker kind="calls" />}
      <CallScreen callId={s.id} threadId={s.threadId} me={s.me} kind={s.kind} people={s.people} iceJson={JSON.stringify(ice)} screenShare={on.screenShare} />
      {recapOn && recap && <RecapControl callId={s.id} status={recap} />}
    </div>
  );
}
