import Link from "next/link";
import { Icon } from "@core/ui";
import { callActive } from "../services/call-active";
import { callSwitches } from "../services/call-switches";
import { callStartAction } from "../actions/call-start-action";

// Under a conversation's header: Voice call / Video call (and Audio room in groups), or "Join call" when one is live.
export async function CallBar({ threadId, threadKind }: { threadId: string; threadKind: string }) {
  const [on, live] = await Promise.all([callSwitches(), callActive(threadId)]);
  const group = threadKind === "group" || threadKind === "team";
  if (!on.calls || (group && !on.group && !on.rooms) || (!group && threadKind !== "direct")) return null;
  if (live) {
    return (
      <Link href={`/messages/call/${live.id}`} className="flex min-h-12 items-center justify-between gap-2 rounded-[14px] border border-teal bg-soft px-4 font-semibold">
        <span className="inline-flex items-center gap-2"><Icon name={live.kind === "video" ? "video" : "speaker"} size={18} />
          {live.kind === "room" ? "Audio room is live" : "Call in progress"} · <span className="num">{live.people}</span> here</span>
        <span>Join</span>
      </Link>
    );
  }
  const start = (kind: string, label: string, icon: "speaker" | "video") => (
    <form action={callStartAction}>
      <input type="hidden" name="thread" value={threadId} /><input type="hidden" name="kind" value={kind} />
      <button type="submit" className="btn btn-secondary min-h-12"><Icon name={icon} size={18} />{label}</button>
    </form>
  );
  return (
    <div className="flex flex-wrap gap-2" aria-label="Calls">
      {(!group || on.group) && start("voice", "Voice call", "speaker")}
      {(!group || on.group) && on.video && start("video", "Video call", "video")}
      {group && on.rooms && start("room", "Audio room", "speaker")}
    </div>
  );
}
