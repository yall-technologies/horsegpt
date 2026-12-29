import { LoadFailed } from "@/components/social/states";
import { liveNumbers } from "@core/policy/live";
import { Card } from "@core/ui";
import { myPicks, type FanEvent } from "../data/fan";
import { raceNumbers } from "../data/numbers";
import { FanField } from "./fan-field";
import { PickButton } from "./fan-forms";

export async function FanStable({ ev }: { ev: FanEvent }) {
  const [picks, { fantasy_picks_max: most }, scale] = await Promise.all([myPicks(ev.id), liveNumbers(["fantasy_picks_max"]), raceNumbers(["fantasy_first_points"])]);
  const total = picks.rows.reduce((s, p) => s + p.points, 0);
  const first = scale?.fantasy_first_points;
  return (
    <div className="grid grid-cols-1 gap-5">
      <Card tone="cream" className="grid grid-cols-1 gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[18px]">My stable{picks.state === "ok" && ` (${picks.rows.length} of ${most})`}</h2>
          {picks.state === "ok" && <p className="font-semibold">{total} {total === 1 ? "point" : "points"}</p>}
        </div>
        <p className="text-[15px] text-muted">
          {ev.picks_open ? `Pick up to ${most} horse-and-rider pairs before the show starts.` : "Picks are closed."}{" "}
          {first != null && `1st place is ${first} points, 2nd is ${Math.max(first - 1, 1)}, and so on. Any lower official place gets 1. `}
          Points come from official results.
        </p>
        {picks.state === "error" ? <LoadFailed what="your picks" href={`/fan?event=${ev.id}`} />
          : picks.rows.length === 0 ? <p className="text-muted">No picks yet.</p> : (
            <ul className="grid grid-cols-1 gap-2">
              {picks.rows.map((p) => (
                <li key={p.pick_key} className="flex items-center gap-3 rounded-[12px] border border-line bg-card p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{p.horse_name}</p>
                    <p className="truncate text-[14.5px] text-muted">{[p.rider_name, p.runs ? `${p.runs} official ${p.runs === 1 ? "run" : "runs"}` : "No results yet"].filter(Boolean).join(" · ")}</p>
                  </div>
                  <p className="shrink-0 font-semibold">{p.points} pts</p>
                  {ev.picks_open && <PickButton event={ev.id} horse={p.horse_name} rider={p.rider_name} picked />}
                </li>
              ))}
            </ul>
          )}
      </Card>
      <FanField ev={ev} full={picks.rows.length >= most} />
    </div>
  );
}
