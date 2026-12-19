import type { Metadata } from "next";
import { buttonClass } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { resultsRules } from "../data/rules";
import { postedPoints, postedSeries, type Series } from "../data/points-read";
import { Block, Frame, Line } from "../components/frame";
import { day, usd } from "../components/format";
import { FIELD } from "../config/limits";

export const pointsMetadata: Metadata = { title: "Season points" };
type SP = Promise<{ s?: string }>;
const CENTS = 100;
const key = (s: Series) => `${s.organization}|${s.season}|${s.series ?? ""}`;

// W20 (RS-10): a series' points as posted, by division, with the as-of date and source on every board. Points are
// never invented: if a series hasn't posted points the page says so.
export async function PointsPage({ searchParams }: { searchParams: SP }) {
  const rules = await resultsRules();
  const all = await postedSeries(rules.setting("results_leaderboard_size") ?? 0);
  const want = ((await searchParams).s ?? "").slice(0, FIELD.link);
  const pick = all.find((s) => key(s) === want) ?? all[0];
  const r = pick ? await postedPoints(pick, rules.setting("results_leaderboard_size") ?? 0) : null;
  const divisions = new Map<string, NonNullable<typeof r>["rows"]>();
  for (const row of r?.rows ?? []) divisions.set(row.division ?? "All", [...(divisions.get(row.division ?? "All") ?? []), row]);
  return (
    <Frame title="Season points" tab="standings" sub="Points exactly as the director or association posted them, with the date and source.">
      {!all.length ? <EmptyState icon="trophy" title="No posted points yet" body="When a series posts its points, they show here as posted." /> : (
        <form method="get" className="flex flex-wrap items-end gap-2">
          <label className="field">Series<select name="s" defaultValue={pick ? key(pick) : ""} className="input">
            {all.map((s) => <option key={key(s)} value={key(s)}>{[s.organization, s.series, s.season].filter(Boolean).join(" · ")}</option>)}
          </select></label>
          <button type="submit" className={buttonClass("secondary", "md")}>Show</button>
        </form>
      )}
      {[...divisions.entries()].map(([d, rows]) => (
        <Block key={d} title={d} n={rows.length}>
          <p className="text-[14.5px] text-muted">As of {day(rows[0]?.as_of)} · {rows[0]?.data_sources?.name ?? "Posted by the series"}</p>
          <ol className="divide-y divide-line">{rows.map((x) => (
            <Line key={x.id}><span className="w-12 font-semibold num">{x.rank ?? "–"}</span>
              <span className="flex-1">{x.rider_name ?? "Rider not listed"}{x.horse_name ? <span className="text-muted"> on {x.horse_name}</span> : null}</span>
              <span className="num font-semibold">{x.points != null ? `${x.points} pts` : "No points posted"}</span>
              {x.money_cents ? <span className="num">{usd(x.money_cents / CENTS)}</span> : null}</Line>
          ))}</ol>
        </Block>
      ))}
    </Frame>
  );
}
