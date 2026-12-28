import { EventForm } from "@/components/events/event-form";
import { dropFollowAction } from "../actions/drop-follow";
import { myFollows } from "../data/follows";
import { Line, Section } from "./section";

const KIND = { place: "Arena", series: "Show, every year" } as const;

/** The arenas and yearly shows a member follows, each with a way to stop. */
export async function FollowsList() {
  const r = await myFollows();
  return (
    <Section id="follows" title="Arenas and shows you follow">
      {r.failed ? <Line>Your follows can&apos;t be read right now. Try again in a minute.</Line> : !r.rows.length ? <Line>You aren&apos;t following any yet. Open an event and follow its arena or the show.</Line> : (
        <ul className="grid gap-2">
          {r.rows.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center gap-2 rounded-[14px] border border-line bg-card p-4">
              <div className="min-w-0 flex-1"><p className="font-semibold long-text">{f.label}</p><p className="text-[15px] text-muted">{KIND[f.kind]}</p></div>
              <EventForm action={dropFollowAction} hidden={{ id: f.id }} inline size="sm" variant="ghost" submit={<>Remove<span className="sr-only">: {f.label}, {KIND[f.kind]}</span></>} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
