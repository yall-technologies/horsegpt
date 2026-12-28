import type { Race } from "../domain/race";
import type { TileFacts } from "./race-tile";
import { TileList } from "./tile-list";

/** One headed list on the home screen. Shows nothing when it has no races. Past `shown`, the rest fold away. */
export function HomeSection({ title, races, shown, ...list }: { title: string; races: Race[]; shown?: number; picked: Set<string>; notes: Map<string, string>; facts: TileFacts }) {
  if (!races.length) return null;
  const first = shown ? races.slice(0, shown) : races, rest = shown ? races.slice(shown) : [];
  return (
    <section aria-label={title} className="grid gap-3">
      <h2 className="text-[19px]">{title}</h2>
      <TileList races={first} {...list} />
      {rest.length > 0 && (
        <details>
          <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Show {rest.length} more</summary>
          <TileList races={rest} {...list} />
        </details>
      )}
    </section>
  );
}
