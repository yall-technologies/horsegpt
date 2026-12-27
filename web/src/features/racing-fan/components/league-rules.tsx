import { raceNumbers } from "../data/numbers";
import type { OneLeague } from "../data/leagues";
import { GAMES } from "../domain/league";
import { disciplineName } from "../domain/race";

/** How this league is played, in plain words. */
export async function LeagueRules({ league: l }: { league: OneLeague }) {
  if (!l.game) return null;
  const rule = l.game === "last_standing" ? await raceNumbers(["race_survive_place"]) : null;
  const only = [l.track, l.discipline && disciplineName(l.discipline)].filter(Boolean).join(", ");
  return (
    <section aria-labelledby="rules-h" className="grid gap-1 rounded-[16px] border border-line bg-side p-4">
      <h2 id="rules-h" className="text-[18px]">Rules: {GAMES[l.game].name}</h2>
      <p>{GAMES[l.game].how}</p>
      {l.game === "last_standing" && (
        <p>{rule && `Your best pick must finish in the top ${rule.race_survive_place}. `}Everybody starts with {l.lives} {l.lives === 1 ? "life" : "lives"}.</p>
      )}
      {only && <p className="long-text">Only races here count: {only}.</p>}
      <p className="text-[15px] text-muted">Everyone in this league sees your name and your points here, even if you keep your game to yourself elsewhere.</p>
    </section>
  );
}
