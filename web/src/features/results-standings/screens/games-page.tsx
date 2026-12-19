import type { Metadata } from "next";
import { EmptyState } from "@core/ui/empty-state";
import { resultsRules } from "../data/rules";
import { games } from "../data/statbook-read";
import { Act } from "../components/act";
import { Block, Frame, Line } from "../components/frame";
import { day } from "../components/format";

export const gamesMetadata: Metadata = { title: "Fan games" };
const BACK = "/results/games";

// R29 (W47): fan picks and daily trivia for points only. BET-1: no money, no odds for money, no bet links, ever.
// Point values and the lock time are Admin settings.
export async function GamesPage() {
  const rules = await resultsRules();
  const g = await games(rules.setting("results_leaderboard_size") ?? 0);
  const win = rules.setting("results_pick_points_win"), top = rules.setting("results_pick_points_top");
  return (
    <Frame title="Fan games" tab="games" sub="Pick winners and answer trivia for points. Points only: there is never money in these games.">
      {rules.on("results_fan_picks") ? (
        <Block title="Picks" n={g.picks.rows.length}>
          {win != null ? <p className="text-muted num">{win} points for the winner{top != null ? `, ${top} for each top-5 pick that places` : ""}.</p> : null}
          {!g.picks.rows.length ? <EmptyState icon="trophy" title="No picks open" body="Picks open before big events." /> : (
            <ul className="divide-y divide-line">{g.picks.rows.map((p) => {
              const mine = g.myPicks.get(p.id);
              return (
                <Line key={p.id}>
                  <div className="min-w-0 flex-1"><p className="font-semibold">{p.title}</p>
                    <p className="text-[14.5px] text-muted">{p.status === "scored" ? `Won by ${p.winner ?? "?"}` : `Locks ${day(p.locks_at)}`}{mine ? ` · your pick ${mine.choice_win}${p.status === "scored" ? `, ${mine.points} points` : ""}` : ""}</p></div>
                  {p.status === "open" ? (
                    <Act act="pick_make" back={BACK} values={{ pick: p.id }} submit={mine ? "Change pick" : "Pick"}>
                      <label className="field">Winner<select name="win" className="input" defaultValue={mine?.choice_win}>{p.choices.map((c) => <option key={c}>{c}</option>)}</select></label>
                    </Act>
                  ) : null}
                </Line>
              );
            })}</ul>
          )}
        </Block>
      ) : null}
      {rules.on("results_trivia") ? (
        <Block title="Trivia" n={g.trivia.rows.length}>
          <ul className="divide-y divide-line">{g.trivia.rows.map((t) => {
            const done = g.answered.get(t.id);
            return (
              <Line key={t.id}>
                <div className="min-w-0 flex-1"><p className="font-semibold">{t.question}</p>
                  <p className="text-[14.5px] text-muted">{done == null ? day(t.asked_on) : done ? "You got it" : "Not this time"} · source {t.source_ref}</p></div>
                {done == null ? (
                  <Act act="trivia_answer" back={BACK} values={{ question: t.id }} submit="Answer">
                    <fieldset className="grid gap-1">{t.choices.map((c, i) => <label key={c} className="flex items-center gap-2"><input type="radio" name="choice" value={i} required />{c}</label>)}</fieldset>
                  </Act>
                ) : null}
              </Line>
            );
          })}</ul>
        </Block>
      ) : null}
      <Block title="Fan leaders" n={g.board.rows.length}>
        <ol className="divide-y divide-line">{g.board.rows.map((r, i) => <Line key={r.member_id}><span className="flex-1">{i + 1}. {r.member_id === g.me ? "You" : "Member"}</span><span className="num">{r.points} points</span></Line>)}</ol>
      </Block>
    </Frame>
  );
}
