import { buttonClass } from "@core/ui/button";
import type { ShowStream } from "../data/races";
import type { Race } from "../domain/race";

/** Live video and replays that the track or show posted. A replay gives the result away, so it can stay hidden. */
export function Watch({ race, streams, hidden }: { race: Race; streams: ShowStream[]; hidden: boolean }) {
  const links = [
    ...(race.stream_url ? [{ url: race.stream_url, label: "Watch live", replay: false }] : []),
    ...(race.replay_url ? [{ url: race.replay_url, label: "Watch the replay", replay: true }] : []),
    ...streams.map((s) => ({ url: s.url, label: `${s.kind === "replay" ? "Watch the replay" : "Watch live"}: ${s.title}`, replay: s.kind === "replay" })),
  ].filter((l) => !(hidden && l.replay));
  if (!links.length) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Video">
      {links.map((l) => (
        <li key={`${l.label}:${l.url}`} className="max-w-full">
          <a href={l.url} target="_blank" rel="noreferrer" className={buttonClass("secondary", "sm", "max-w-full whitespace-normal! long-text")}>{l.label}</a>
        </li>
      ))}
    </ul>
  );
}
