import type { Metadata } from "next";
import { EmptyState } from "@core/ui/empty-state";
import { resultsRules } from "../data/rules";
import { arenas } from "../data/statbook-read";
import { Block, Frame, Line } from "../components/frame";
import { NUM } from "../config/limits";

export const arenasMetadata: Metadata = { title: "Arenas" };

// R27 (W45): each arena with its pen and ground, and the fastest run per discipline and season from runs we hold.
// A record needs at least the Admin's minimum number of runs before it shows as a record.
export async function ArenasPage() {
  const rules = await resultsRules();
  const min = rules.setting("results_record_min_runs") ?? 0;
  const a = await arenas(rules.setting("results_history_shown") ?? 0);
  return (
    <Frame title="Arenas" tab="arenas" off={!rules.on("results_arena_records")} sub="Pen size, ground and the arena records from runs we hold.">
      {!a.arenas.rows.length ? <EmptyState icon="map" title="No arenas yet" body="Arenas fill in as events add their arena." /> : a.arenas.rows.map((x) => {
        const recs = a.records.rows.filter((r) => r.arena_id === x.id && r.runs >= min);
        return (
          <Block key={x.id} title={x.name}>
            <p className="text-muted">{[x.city, x.state].filter(Boolean).join(", ")}{x.pen_size ? ` · pen ${x.pen_size}` : ""}{x.ground ? ` · ground ${x.ground}` : ""}</p>
            {x.pattern_notes ? <p>{x.pattern_notes}</p> : null}
            <ul className="divide-y divide-line">{recs.map((r) => (
              <Line key={`${r.discipline}-${r.season}`}><span className="flex-1">{r.season} {r.discipline ?? ""}: {r.best_rider ?? "Rider"}{r.best_horse ? ` on ${r.best_horse}` : ""}</span>
                <span className="num">{r.best_time != null ? `${r.best_time.toFixed(NUM.timeDecimals)} s` : ""} · {r.runs} runs</span></Line>
            ))}</ul>
          </Block>
        );
      })}
    </Frame>
  );
}
