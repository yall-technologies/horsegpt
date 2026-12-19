import Link from "next/link";
import type { Message } from "../services/list-messages";
import type { ActionSwitches } from "../services/action-switches";
import { MessageBubble } from "./message-bubble";
import { chatObjects } from "../services/chat-objects";
import { locationsFor } from "../services/locations-for";
import { mediaSwitches } from "../services/media-switches";
import { mediaPrefs } from "../services/media-prefs";
import { callSwitches } from "../services/call-switches";
import { buttonsFor } from "../services/buttons-for";
import { protectExtras } from "../services/protect-extras";

// The bubbles of one conversation (with their polls, checklists, event cards and my low-data choice), oldest first, with older/newest paging. In a 1:1 chat `otherName` names the other
// member and "Read" shows under your last message; in a group or team chat (otherName null) each bubble shows its sender.
export async function MessageList({ threadId, rows, page, before, otherName, otherReadAt, empty, links, on, translations, base, sealed }: {
  threadId: string; rows: Message[]; page: number; before: string | null; otherName: string | null;
  otherReadAt: string | null; empty: string; links: Map<string, string>; on: ActionSwitches; translations?: Map<string, string>; base?: string; sealed?: { me: string } | null;
}) {
  const home = base ?? `/messages/${threadId}`;
  const now = new Date();
  const ids = rows.map((m) => m.id);
  const [objects, spots, media, prefs, calls, buttons, extras] = await Promise.all([chatObjects(ids), locationsFor(ids), mediaSwitches(), mediaPrefs(), callSwitches(), buttonsFor(ids), protectExtras(threadId, ids, Boolean(sealed))]);
  const lock = sealed ? { me: sealed.me, keys: extras.keys.map((k) => ({ id: k.id, jwk: k.jwk })) } : null;
  const view = { lowData: media.lowData && prefs.lowData, livePhotos: media.livePhotos, speed: media.speed, describe: media.alt, calls: calls.calls };
  const first = rows[0];
  const lastMineAt = [...rows].reverse().find((m) => m.from_me)?.sent_at ?? null;
  return (
    <>
      {rows.length >= page && first && (
        <Link href={`${home}?before=${encodeURIComponent(first.sent_at)}`} className="inline-flex min-h-12 items-center justify-self-center font-semibold">Show older messages</Link>
      )}
      {before && <Link href={home} className="inline-flex min-h-12 items-center justify-self-center font-semibold">Back to the newest</Link>}
      {rows.length === 0 ? <p className="py-8 text-center text-muted">{empty}</p> : (
        <ol className="grid gap-2">
          {rows.map((m) => {
            const lastMine = m.from_me && m.sent_at === lastMineAt && otherName;
            const read = lastMine && otherReadAt && otherReadAt >= m.sent_at;
            return (
              <MessageBubble key={m.id} threadId={threadId} m={m} who={m.from_me ? "You" : otherName ?? m.sender_name}
                showName={!otherName && !m.from_me} status={lastMine ? (read ? "Read" : "Sent") : null} links={links} on={on} now={now} translated={translations?.get(m.id)} object={objects.get(m.id)} spot={spots.get(m.id)} buttons={buttons.get(m.id)} view={view}
                once={extras.viewOnce.get(m.id)} box={lock && extras.boxes.has(m.id) ? { ...lock, box: extras.boxes.get(m.id) ?? "" } : undefined} />
            );
          })}
        </ol>
      )}
    </>
  );
}
